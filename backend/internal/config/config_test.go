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
		c.Argon2.Memory != 19456 || c.Argon2.Time != 2 || c.Argon2.Threads != 1 || c.DBPath != "data/dev.db" || len(c.ServerSecret) == 0 {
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
	for k, v := range map[string]string{"APP_ENV": "prod", "SIGNUP_MODE": "closed", "PASSWORD_MIN": "x", "PASSWORD_MAX": "32", "COOKIE_SECURE": "maybe", "MAIL_MODE": "resend"} {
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
