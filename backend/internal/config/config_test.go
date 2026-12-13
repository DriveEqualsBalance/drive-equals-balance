package config

import (
	"strings"
	"testing"
)

func env(m map[string]string) func(string) string { return func(k string) string { return m[k] } }

func TestDevelopmentDefaults(t *testing.T) {
	c, err := Load(env(nil))
	if err != nil {
		t.Fatal(err)
	}
	if c.Env != "development" || c.Port != "8080" || c.PublicOrigin != "http://localhost:3000" || c.SessionCookie != "deb_session" ||
		c.CookieSecure || c.MailMode != "console" || c.PasswordMin != 15 || c.PasswordMax != 128 || c.SignupMode != "open" ||
		c.Argon2.Memory != 19456 || c.Argon2.Time != 2 || c.Argon2.Threads != 1 ||
		c.DatabaseURL != "postgres://localhost:5432/deb_dev?sslmode=disable" || len(c.ServerSecret) == 0 {
		t.Fatalf("defaults %+v", c)
	}
}

func TestProductionRefusesDevShortcuts(t *testing.T) {
	_, err := Load(env(map[string]string{"APP_ENV": "production"}))
	if err == nil {
		t.Fatal("production with defaults must not start")
	}
	for _, want := range []string{"PUBLIC_ORIGIN must be https", "MAIL_MODE=console", "SERVER_SECRET"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error %q does not mention %q", err, want)
		}
	}
	_, err = Load(env(map[string]string{"APP_ENV": "production", "COOKIE_SECURE": "false", "PUBLIC_ORIGIN": "https://www.example.com"}))
	if err == nil || !strings.Contains(err.Error(), "COOKIE_SECURE") {
		t.Errorf("insecure cookie in production: %v", err)
	}
	c, _ := Load(env(map[string]string{"APP_ENV": "production"}))
	if c.SessionCookie != "__Host-deb_session" || !c.CookieSecure {
		t.Errorf("production cookie defaults %q secure=%v", c.SessionCookie, c.CookieSecure)
	}
}

func TestBadValues(t *testing.T) {
	for k, v := range map[string]string{"APP_ENV": "prod", "SIGNUP_MODE": "closed", "PASSWORD_MIN": "x", "PASSWORD_MAX": "32", "COOKIE_SECURE": "maybe", "MAIL_MODE": "smtp"} {
		if _, err := Load(env(map[string]string{k: v})); err == nil {
			t.Errorf("%s=%s accepted", k, v)
		}
	}
}

func TestSubKeysDiffer(t *testing.T) {
	c, _ := Load(env(nil))
	if string(c.SubKey("a")) == string(c.SubKey("b")) {
		t.Fatal("sub-keys for different purposes must differ")
	}
}

// prodEnv is a production environment that passes every check except the ones a test overrides.
func prodEnv(over map[string]string) map[string]string {
	m := map[string]string{
		"APP_ENV":       "production",
		"PUBLIC_ORIGIN": "https://www.example.com",
		"MAIL_MODE":     "console",
		"SERVER_SECRET": strings.Repeat("s", 48),
		"DATABASE_URL":  "postgres://app:pw@db.example.com:5432/deb?sslmode=require",
	}
	for k, v := range over {
		m[k] = v
	}
	return m
}

func TestDatabaseURLGuard(t *testing.T) {
	// MAIL_MODE=console is always refused in production, so check only for the DATABASE_URL errors.
	dbErr := func(over map[string]string) string {
		_, err := Load(env(prodEnv(over)))
		if err == nil {
			return ""
		}
		var out []string
		for _, line := range strings.Split(err.Error(), "\n") {
			if strings.Contains(line, "DATABASE_URL") {
				out = append(out, line)
			}
		}
		return strings.Join(out, "; ")
	}
	if e := dbErr(nil); e != "" {
		t.Errorf("sslmode=require refused: %s", e)
	}
	for _, ok := range []string{"verify-full", "verify-ca"} {
		if e := dbErr(map[string]string{"DATABASE_URL": "postgres://db.example.com/deb?sslmode=" + ok}); e != "" {
			t.Errorf("sslmode=%s refused: %s", ok, e)
		}
	}
	if e := dbErr(map[string]string{"DATABASE_URL": "host=db.example.com dbname=deb sslmode=verify-full"}); e != "" {
		t.Errorf("key=value DSN with verify-full refused: %s", e)
	}
	for name, url := range map[string]string{
		"unset":             "",
		"sslmode=disable":   "postgres://db.example.com/deb?sslmode=disable",
		"no sslmode":        "postgres://db.example.com/deb",
		"sslmode=prefer":    "postgres://db.example.com/deb?sslmode=prefer",
		"sslmode=allow":     "postgres://db.example.com/deb?sslmode=allow",
		"key=value disable": "host=db.example.com dbname=deb sslmode=disable",
	} {
		if e := dbErr(map[string]string{"DATABASE_URL": url}); e == "" {
			t.Errorf("production accepted DATABASE_URL %s (%q)", name, url)
		}
	}
	// Outside development there is no default: the dev URL is never used by accident.
	c, _ := Load(env(map[string]string{"APP_ENV": "staging"}))
	if c.DatabaseURL != "" {
		t.Errorf("staging defaulted DATABASE_URL to %q", c.DatabaseURL)
	}
	// Development accepts the local default (sslmode=disable).
	if _, err := Load(env(map[string]string{"DATABASE_URL": "postgres://localhost:5432/deb_dev?sslmode=disable"})); err != nil {
		t.Errorf("development refused a local sslmode=disable URL: %v", err)
	}
}

func TestResendMailConfig(t *testing.T) {
	// MAIL_MODE=resend needs both the key and a From address, in any environment.
	for name, over := range map[string]map[string]string{
		"no key":   {"MAIL_MODE": "resend", "MAIL_FROM": "Drive Equals Balance <no-reply@example.com>"},
		"no from":  {"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x"},
		"bad from": {"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "not an address"},
	} {
		if _, err := Load(env(over)); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	c, err := Load(env(map[string]string{"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "Drive Equals Balance <no-reply@example.com>"}))
	if err != nil || c.MailMode != "resend" || c.ResendAPIKey != "re_x" || c.MailFrom != "Drive Equals Balance <no-reply@example.com>" {
		t.Fatalf("resend config %+v: %v", c, err)
	}
	// Production with Resend configured passes every check.
	if _, err := Load(env(prodEnv(map[string]string{"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "no-reply@example.com"}))); err != nil {
		t.Errorf("production with resend refused: %v", err)
	}
}
