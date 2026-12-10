package auth

import (
	_ "embed"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Reasons returned in a weak_password error (members-api.md §1).
const (
	ReasonTooShort      = "too_short"
	ReasonTooLong       = "too_long"
	ReasonCommon        = "common"
	ReasonContainsEmail = "contains_email"
)

// Policy is the NIST SP 800-63B-4 password policy: length in Unicode code points after NFC, no
// composition rules, a blocklist, and not containing the email's local part. Passwords are never
// truncated.
type Policy struct {
	Min int // 15 for a password used as the only factor
	Max int // 128
}

// DefaultPolicy is the v1 policy.
var DefaultPolicy = Policy{Min: 15, Max: 128}

//go:embed blocklist.txt
var blocklistText string

var blocklist = func() map[string]bool {
	m := map[string]bool{}
	for _, line := range strings.Split(blocklistText, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		m[strings.ToLower(line)] = true
		m[stripSpace(strings.ToLower(line))] = true
	}
	return m
}()

// contextWords are site-specific words that make a password predictable on their own.
var contextWords = []string{"driveequalsbalance", "drive equals balance", "driveequalbalance"}

// Check returns the reasons pw fails the policy for the account email (empty if it passes).
func (p Policy) Check(pw, email string) []string {
	pw = Normalize(pw)
	n := utf8.RuneCountInString(pw)
	var reasons []string
	switch {
	case n < p.Min:
		reasons = append(reasons, ReasonTooShort)
	case n > p.Max:
		reasons = append(reasons, ReasonTooLong)
	}
	lower := strings.ToLower(pw)
	if isCommon(lower) {
		reasons = append(reasons, ReasonCommon)
	}
	if containsEmail(lower, email) {
		reasons = append(reasons, ReasonContainsEmail)
	}
	return reasons
}

func isCommon(lower string) bool {
	compact := stripSpace(lower)
	if blocklist[lower] || blocklist[compact] {
		return true
	}
	for _, w := range contextWords {
		if compact == stripSpace(w) || strings.TrimRight(compact, "0123456789!?.") == stripSpace(w) {
			return true
		}
	}
	return repeatedChunk(compact) || isSequence(compact)
}

// repeatedChunk reports whether s is one chunk of up to 4 runes repeated ("aaaa…", "abcabc…").
func repeatedChunk(s string) bool {
	r := []rune(s)
	if len(r) == 0 {
		return false
	}
	for size := 1; size <= 4 && size < len(r); size++ {
		ok := true
		for i := size; i < len(r); i++ {
			if r[i] != r[i%size] {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}

// isSequence reports whether s steps by +1 or -1 throughout ("abcdef…", "987654…").
func isSequence(s string) bool {
	r := []rune(s)
	if len(r) < 3 {
		return false
	}
	step := r[1] - r[0]
	if step != 1 && step != -1 {
		return false
	}
	for i := 2; i < len(r); i++ {
		if r[i]-r[i-1] != step {
			return false
		}
	}
	return true
}

// containsEmail reports whether the password contains the whole email or its local part (with
// and without a +tag). Local parts shorter than 3 runes are ignored: "jo" would reject too much.
func containsEmail(lowerPw, email string) bool {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return false
	}
	compact := stripSpace(lowerPw)
	if strings.Contains(compact, email) {
		return true
	}
	at := strings.LastIndex(email, "@")
	if at <= 0 {
		return false
	}
	locals := []string{email[:at]}
	if plus := strings.Index(email[:at], "+"); plus > 0 {
		locals = append(locals, email[:plus])
	}
	for _, l := range locals {
		if utf8.RuneCountInString(l) >= 3 && strings.Contains(compact, l) {
			return true
		}
	}
	return false
}

func stripSpace(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1
		}
		return r
	}, s)
}
