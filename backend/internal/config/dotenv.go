package config

import (
	"bufio"
	"errors"
	"io/fs"
	"os"
	"regexp"
	"strings"
)

// EnvFile is the local settings file the server reads at startup, relative to the working
// directory (backend/ under npm run dev:api and go run .). Git ignores it (*.local).
const EnvFile = ".env.local"

var envKey = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

// LoadEnvFile sets each KEY=value from path that the environment doesn't already have, so a
// variable set in the shell (or by the host, e.g. Vercel) always wins. It returns how many it
// set; a missing file is not an error. Lines are KEY=value, optionally prefixed with export;
// values may be "double" or 'single' quoted; an unquoted value ends at a whitespace-preceded #.
// Lines that aren't settings are ignored.
func LoadEnvFile(path string, lookup func(string) (string, bool), set func(string, string) error) (int, error) {
	f, err := os.Open(path)
	if errors.Is(err, fs.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	defer f.Close()
	n := 0
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")
		key, raw, ok := strings.Cut(line, "=")
		key = strings.TrimSpace(key)
		if !ok || !envKey.MatchString(key) {
			continue
		}
		if _, exists := lookup(key); exists {
			continue
		}
		if err := set(key, envValue(strings.TrimSpace(raw))); err != nil {
			return n, err
		}
		n++
	}
	return n, sc.Err()
}

func envValue(raw string) string {
	if len(raw) > 0 && (raw[0] == '"' || raw[0] == '\'') {
		if end := strings.IndexByte(raw[1:], raw[0]); end >= 0 {
			return raw[1 : end+1]
		}
	}
	for i := 1; i < len(raw); i++ {
		if raw[i] == '#' && (raw[i-1] == ' ' || raw[i-1] == '\t') {
			return strings.TrimSpace(raw[:i])
		}
	}
	return raw
}
