package config

import (
	"maps"
	"slices"
	"strings"
	"testing"
)

// testNeonAuth is a well-formed NEON_AUTH_BASE_URL. env supplies it unless the map names the
// variable (an empty value then means unset), since every mode that loads this config needs one.
const testNeonAuth = "https://ep-test-123.neonauth.example.com/neondb/auth"

func env(m map[string]string) func(string) string {
	return func(k string) string {
		if v, ok := m[k]; ok || k != "NEON_AUTH_BASE_URL" {
			return v
		}
		return testNeonAuth
	}
}

func TestDevelopmentDefaults(t *testing.T) {
	c, err := Load(env(nil))
	if err != nil {
		t.Fatal(err)
	}
	if c.Env != "development" || c.Port != "8080" || c.PublicOrigin != "http://localhost:3000" ||
		c.CookieSecure || c.MailMode != "console" || c.SignupMode != "open" || c.NeonAuthBaseURL != testNeonAuth ||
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
	if !c.CookieSecure {
		t.Errorf("production COOKIE_SECURE default = %v", c.CookieSecure)
	}
}

func TestBadValues(t *testing.T) {
	for k, v := range map[string]string{"APP_ENV": "prod", "SIGNUP_MODE": "closed", "COOKIE_SECURE": "maybe", "MAIL_MODE": "smtp"} {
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
		"APP_ENV":        "production",
		"PUBLIC_ORIGIN":  "https://www.example.com",
		"MAIL_MODE":      "resend",
		"MAIL_FROM":      "Drive Equals Balance <no-reply@example.com>",
		"RESEND_API_KEY": "re_x",
		"SERVER_SECRET":  strings.Repeat("s", 48),
		"DATABASE_URL":   "postgres://app:pw@db.example.com:5432/deb?sslmode=require",
		"CRON_SECRET":    strings.Repeat("c", 32),

		"NEON_AUTH_BASE_URL": testNeonAuth,
	}
	for k, v := range over {
		m[k] = v
	}
	return m
}

func TestDatabaseURLGuard(t *testing.T) {
	// Check only for the DATABASE_URL errors.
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

func TestCronSecret(t *testing.T) {
	ok := prodEnv(map[string]string{"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "no-reply@example.com"})
	if c, err := Load(env(ok)); err != nil || c.CronSecret != strings.Repeat("c", 32) {
		t.Fatalf("production with CRON_SECRET: %v", err)
	}
	for name, v := range map[string]string{"unset": "", "short": "too-short"} {
		over := maps.Clone(ok)
		over["CRON_SECRET"] = v
		if _, err := Load(env(over)); err == nil || !strings.Contains(err.Error(), "CRON_SECRET") {
			t.Errorf("production with CRON_SECRET %s: %v", name, err)
		}
	}
	// Development doesn't need one (cleanup runs in-process there).
	if _, err := Load(env(nil)); err != nil {
		t.Errorf("development without CRON_SECRET: %v", err)
	}
}

func TestVercelPreviewOrigins(t *testing.T) {
	base := prodEnv(map[string]string{
		"APP_ENV": "staging", "MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "no-reply@example.com",
		"VERCEL_ENV": "preview", "VERCEL_URL": "deb-abc123-team.vercel.app", "VERCEL_BRANCH_URL": "deb-git-feature-team.vercel.app",
	})
	delete(base, "PUBLIC_ORIGIN")
	c, err := Load(env(base))
	if err != nil {
		t.Fatal(err)
	}
	// Email links use the branch URL, which stays the same across the branch's deployments.
	if c.PublicOrigin != "https://deb-git-feature-team.vercel.app" {
		t.Errorf("PublicOrigin = %q", c.PublicOrigin)
	}
	if !slices.Equal(c.ExtraOrigins, []string{"https://deb-abc123-team.vercel.app"}) {
		t.Errorf("ExtraOrigins = %v", c.ExtraOrigins)
	}
	if !c.Preview {
		t.Error("VERCEL_ENV=preview: Preview = false")
	}
	// An explicit PUBLIC_ORIGIN wins; both Vercel URLs are still accepted.
	base["PUBLIC_ORIGIN"] = "https://staging.example.com"
	c, _ = Load(env(base))
	if c.PublicOrigin != "https://staging.example.com" || !slices.Equal(c.ExtraOrigins, []string{"https://deb-git-feature-team.vercel.app", "https://deb-abc123-team.vercel.app"}) {
		t.Errorf("explicit origin: %q %v", c.PublicOrigin, c.ExtraOrigins)
	}
	// Production never trusts the deployment URLs: only PUBLIC_ORIGIN.
	prod := prodEnv(map[string]string{"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "no-reply@example.com",
		"VERCEL_ENV": "production", "VERCEL_URL": "deb-abc123-team.vercel.app", "VERCEL_BRANCH_URL": "deb-git-main-team.vercel.app"})
	c, _ = Load(env(prod))
	if c.PublicOrigin != "https://www.example.com" || len(c.ExtraOrigins) != 0 || c.Preview {
		t.Errorf("production: %q %v preview=%v", c.PublicOrigin, c.ExtraOrigins, c.Preview)
	}
}

// NEON_AUTH_BASE_URL is needed only to serve: migrate, seed and invite (and the Vercel build,
// which runs migrate) load without it, and ValidateServe refuses to serve without it. A value that
// is present is checked whenever the config loads. Errors name the variable, never the value.
func TestNeonAuthBaseURL(t *testing.T) {
	ok := prodEnv(map[string]string{"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "no-reply@example.com"})
	c, err := Load(env(ok))
	if err != nil || c.NeonAuthBaseURL != testNeonAuth {
		t.Fatalf("production with NEON_AUTH_BASE_URL: %q %v", c.NeonAuthBaseURL, err)
	}
	if err := c.ValidateServe(); err != nil {
		t.Errorf("serve check with NEON_AUTH_BASE_URL set: %v", err)
	}
	if c, _ := Load(env(map[string]string{"NEON_AUTH_BASE_URL": testNeonAuth + "/"})); c.NeonAuthBaseURL != testNeonAuth {
		t.Errorf("trailing slash kept: %q", c.NeonAuthBaseURL)
	}
	for _, appEnv := range []string{"development", "staging", "production"} {
		for _, v := range []string{"", "   "} {
			over := maps.Clone(ok)
			over["APP_ENV"] = appEnv
			over["NEON_AUTH_BASE_URL"] = v
			c, err := Load(env(over))
			if err != nil {
				t.Errorf("%s, NEON_AUTH_BASE_URL unset: Load refused (migrate must work without it): %v", appEnv, err)
			}
			if err := c.ValidateServe(); err == nil || !strings.Contains(err.Error(), "NEON_AUTH_BASE_URL") {
				t.Errorf("%s, NEON_AUTH_BASE_URL unset: serve check = %v", appEnv, err)
			}
		}
		for name, v := range map[string]string{
			"no scheme":   "ep-test.neonauth.example.com/neondb/auth",
			"not http":    "ftp://ep-test.neonauth.example.com/auth",
			"no host":     "https:///neondb/auth",
			"credentials": "https://user:s3cret-value@ep-test.neonauth.example.com/auth",
		} {
			over := maps.Clone(ok)
			over["APP_ENV"] = appEnv
			over["NEON_AUTH_BASE_URL"] = v
			_, err := Load(env(over))
			if err == nil || !strings.Contains(err.Error(), "NEON_AUTH_BASE_URL") {
				t.Errorf("%s, NEON_AUTH_BASE_URL %s: %v", appEnv, name, err)
				continue
			}
			if strings.Contains(err.Error(), v) || strings.Contains(err.Error(), "s3cret") {
				t.Errorf("%s, NEON_AUTH_BASE_URL %s: error echoes the value: %v", appEnv, name, err)
			}
		}
	}
	// Plain http is for development only (a local fake issuer).
	if _, err := Load(env(map[string]string{"NEON_AUTH_BASE_URL": "http://127.0.0.1:4000"})); err != nil {
		t.Errorf("development refused an http URL: %v", err)
	}
	over := maps.Clone(ok)
	over["NEON_AUTH_BASE_URL"] = "http://ep-test.neonauth.example.com/auth"
	if _, err := Load(env(over)); err == nil || !strings.Contains(err.Error(), "NEON_AUTH_BASE_URL must be https") {
		t.Errorf("production accepted an http NEON_AUTH_BASE_URL: %v", err)
	}
}

// NEON_API_KEY and NEON_PROJECT_ID are optional: with both set (and an ep-… Auth URL) account
// deletion can delete the Neon user; with either missing it is off. NEON_API_URL defaults to
// Neon's v2 API. Its checks are serve-only, so migrate never fails on them. No error echoes the key.
func TestNeonAdminAPI(t *testing.T) {
	const key = "napi_secret_value_0123456789"
	c, err := Load(env(nil))
	if err != nil {
		t.Fatal(err)
	}
	if c.NeonAPIURL != "https://console.neon.tech/api/v2" || c.NeonAPIKey != "" || c.NeonProjectID != "" || c.NeonAdminConfigured() {
		t.Fatalf("defaults %q %q %q %v", c.NeonAPIURL, c.NeonAPIKey, c.NeonProjectID, c.NeonAdminConfigured())
	}
	for name, over := range map[string]map[string]string{"key only": {"NEON_API_KEY": key}, "project only": {"NEON_PROJECT_ID": "proj-1"}} {
		c, err := Load(env(prodEnv(over)))
		if err != nil {
			t.Errorf("%s: %v", name, err)
		}
		if err := c.ValidateServe(); err != nil {
			t.Errorf("%s: serve check: %v", name, err)
		}
		if c.NeonAdminConfigured() {
			t.Errorf("%s: configured", name)
		}
	}
	c, err = Load(env(map[string]string{"NEON_API_KEY": key, "NEON_PROJECT_ID": "proj-1", "NEON_API_URL": "http://127.0.0.1:9999/"}))
	if err != nil || c.ValidateServe() != nil || !c.NeonAdminConfigured() || c.NeonAPIKey != key || c.NeonProjectID != "proj-1" || c.NeonAPIURL != "http://127.0.0.1:9999" {
		t.Fatalf("set: %+v %v %v", c, err, c.ValidateServe())
	}
	for name, over := range map[string]map[string]string{
		"not a URL":           {"NEON_API_URL": "console.neon.tech"},
		"http in production":  {"NEON_API_URL": "http://console.neon.tech/api/v2"},
		"Auth URL with no ep": {"NEON_AUTH_BASE_URL": "https://auth.example.com/neondb/auth"},
	} {
		m := prodEnv(map[string]string{"NEON_API_KEY": key, "NEON_PROJECT_ID": "proj-1"})
		for k, v := range over {
			m[k] = v
		}
		c, err := Load(env(m)) // what migrate runs: must pass
		if err != nil {
			t.Errorf("%s: Load (migrate) refused: %v", name, err)
		}
		err = c.ValidateServe()
		if err == nil || !strings.Contains(err.Error(), "NEON_") {
			t.Errorf("%s: serve check = %v", name, err)
		} else if strings.Contains(err.Error(), key) {
			t.Errorf("%s: error echoes the key", name)
		}
	}
}

// MAIL_ASSET_ORIGIN is where email images load from. It defaults to PUBLIC_ORIGIN (after the
// preview default), and must be https outside development like PUBLIC_ORIGIN.
func TestMailAssetOrigin(t *testing.T) {
	base := prodEnv(map[string]string{"MAIL_MODE": "resend", "RESEND_API_KEY": "re_x", "MAIL_FROM": "no-reply@example.com"})
	c, err := Load(env(base))
	if err != nil {
		t.Fatal(err)
	}
	if c.MailAssetOrigin != c.PublicOrigin {
		t.Errorf("default MailAssetOrigin = %q, want PUBLIC_ORIGIN %q", c.MailAssetOrigin, c.PublicOrigin)
	}
	preview := maps.Clone(base)
	delete(preview, "PUBLIC_ORIGIN")
	preview["APP_ENV"] = "staging"
	preview["VERCEL_ENV"] = "preview"
	preview["VERCEL_BRANCH_URL"] = "deb-git-feature-team.vercel.app"
	preview["MAIL_ASSET_ORIGIN"] = "https://www.example.com/"
	c, err = Load(env(preview))
	if err != nil {
		t.Fatal(err)
	}
	if c.PublicOrigin != "https://deb-git-feature-team.vercel.app" || c.MailAssetOrigin != "https://www.example.com" {
		t.Errorf("preview: PublicOrigin %q, MailAssetOrigin %q", c.PublicOrigin, c.MailAssetOrigin)
	}
	plain := maps.Clone(base)
	plain["MAIL_ASSET_ORIGIN"] = "http://www.example.com"
	if _, err := Load(env(plain)); err == nil || !strings.Contains(err.Error(), "MAIL_ASSET_ORIGIN") {
		t.Errorf("http MAIL_ASSET_ORIGIN outside development: err = %v", err)
	}
}
