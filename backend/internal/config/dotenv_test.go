package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadEnvFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env.local")
	content := `# a comment

APP_ENV=development              # trailing note, as in .env.example
export PORT=8081
MAIL_FROM="Drive Equals Balance <no-reply@example.com>"   # quoted, spaces and <>
SINGLE='single # kept'
HASHY=abc#def
EMPTY=
SHELL_WINS=from-file
not a setting line
`
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	env := map[string]string{"SHELL_WINS": "from-shell"}
	lookup := func(k string) (string, bool) { v, ok := env[k]; return v, ok }
	set := func(k, v string) error { env[k] = v; return nil }

	n, err := LoadEnvFile(path, lookup, set)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]string{
		"APP_ENV":    "development",
		"PORT":       "8081",
		"MAIL_FROM":  "Drive Equals Balance <no-reply@example.com>",
		"SINGLE":     "single # kept",
		"HASHY":      "abc#def",
		"EMPTY":      "",
		"SHELL_WINS": "from-shell", // the environment beats the file
	}
	for k, v := range want {
		if got, ok := env[k]; !ok || got != v {
			t.Errorf("%s = %q (set %v), want %q", k, got, ok, v)
		}
	}
	if n != 6 {
		t.Errorf("loaded %d settings, want 6 (SHELL_WINS was already set)", n)
	}
}

func TestLoadEnvFileMissingIsFine(t *testing.T) {
	n, err := LoadEnvFile(filepath.Join(t.TempDir(), "nope"), os.LookupEnv, os.Setenv)
	if err != nil || n != 0 {
		t.Fatalf("missing file: n=%d err=%v", n, err)
	}
}
