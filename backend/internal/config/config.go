// Package config reads the server's settings from the environment and refuses unsafe
// combinations outside development.
package config

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"strconv"
	"strings"
)

// Config is the server configuration. See backend/README.md for every variable.
type Config struct {
	Env             string // development | staging | production
	Port            string
	PublicOrigin    string
	MailAssetOrigin string   // where email images load from: public even when PublicOrigin is a protected preview
	ExtraOrigins    []string // a Vercel preview's own URLs, also accepted as Origin
	Preview         bool     // VERCEL_ENV=preview: the Neon admin client refuses the default branch
	CronSecret      string   // bearer token Vercel's scheduler sends to /api/internal/cleanup
	DatabaseURL     string   // Postgres connection URL
	NeonAuthBaseURL string   // the Neon Auth URL of this branch; tokens must be issued by it
	NeonAPIURL      string   // Neon's management API, for deleting a Neon Auth user
	NeonAPIKey      string   // project-scoped Neon API key; never logged
	NeonProjectID   string   // the Neon project holding this branch
	CookieSecure    bool     // a secure (https) deployment: sends HSTS
	MailMode        string   // console | resend
	MailFrom        string   // From address for resend, on a domain verified in Resend
	ResendAPIKey    string
	SignupMode      string // open | invite
	ServerSecret    []byte
	TrustProxy      bool
}

// Dev reports whether this is a development build.
func (c Config) Dev() bool { return c.Env == "development" }

// DevDatabaseURL is the development default for DATABASE_URL: the local Homebrew Postgres as the
// current OS user.
const DevDatabaseURL = "postgres://localhost:5432/deb_dev?sslmode=disable"

// DefaultNeonAPIURL is Neon's management API (NEON_API_URL's default).
const DefaultNeonAPIURL = "https://console.neon.tech/api/v2"

const devSecret = "dev-only-secret-change-me-in-any-shared-environment"

// Load reads the configuration with getenv (os.Getenv in main).
func Load(getenv func(string) string) (Config, error) {
	get := func(k, def string) string {
		if v := strings.TrimSpace(getenv(k)); v != "" {
			return v
		}
		return def
	}
	var errs []error
	boolv := func(k string, def bool) bool {
		s := get(k, "")
		if s == "" {
			return def
		}
		b, err := strconv.ParseBool(s)
		if err != nil {
			errs = append(errs, fmt.Errorf("%s: not a boolean: %q", k, s))
			return def
		}
		return b
	}

	c := Config{Env: get("APP_ENV", "development")}
	dev := c.Dev()
	c.Port = get("PORT", "8080")
	c.PublicOrigin = strings.TrimRight(get("PUBLIC_ORIGIN", "http://localhost:3000"), "/")
	// On a Vercel preview, the site is served from the deployment's own URLs, so those must pass
	// the Origin check. VERCEL_BRANCH_URL stays the same across a branch's deployments, so it is
	// the default PUBLIC_ORIGIN there (for email links). Production only trusts PUBLIC_ORIGIN.
	if getenv("VERCEL_ENV") == "preview" {
		c.Preview = true
		var vercel []string
		for _, k := range []string{"VERCEL_BRANCH_URL", "VERCEL_URL"} {
			if h := get(k, ""); h != "" {
				vercel = append(vercel, "https://"+h)
			}
		}
		if get("PUBLIC_ORIGIN", "") == "" && len(vercel) > 0 {
			c.PublicOrigin, vercel = vercel[0], vercel[1:]
		}
		c.ExtraOrigins = vercel
	}
	c.MailAssetOrigin = strings.TrimRight(get("MAIL_ASSET_ORIGIN", c.PublicOrigin), "/")
	c.CronSecret = get("CRON_SECRET", "")
	defDB := ""
	if dev {
		defDB = DevDatabaseURL
	}
	c.DatabaseURL = get("DATABASE_URL", defDB)
	c.NeonAuthBaseURL = strings.TrimRight(get("NEON_AUTH_BASE_URL", ""), "/")
	c.NeonAPIURL = strings.TrimRight(get("NEON_API_URL", DefaultNeonAPIURL), "/")
	c.NeonAPIKey = get("NEON_API_KEY", "")
	c.NeonProjectID = get("NEON_PROJECT_ID", "")
	c.CookieSecure = boolv("COOKIE_SECURE", !dev)
	c.MailMode = get("MAIL_MODE", "console")
	c.MailFrom = get("MAIL_FROM", "")
	c.ResendAPIKey = get("RESEND_API_KEY", "")
	c.SignupMode = get("SIGNUP_MODE", "open")
	c.TrustProxy = boolv("TRUST_PROXY", dev)
	secret := get("SERVER_SECRET", "")
	if secret == "" && dev {
		secret = devSecret
	}
	c.ServerSecret = []byte(secret)

	if len(errs) > 0 {
		return c, errors.Join(errs...)
	}
	return c, c.Validate()
}

// Validate checks the configuration, and refuses development shortcuts outside development.
func (c Config) Validate() error {
	var errs []error
	switch c.Env {
	case "development", "staging", "production":
	default:
		errs = append(errs, fmt.Errorf("APP_ENV must be development, staging or production, not %q", c.Env))
	}
	if c.SignupMode != "open" && c.SignupMode != "invite" {
		errs = append(errs, fmt.Errorf("SIGNUP_MODE must be open or invite, not %q", c.SignupMode))
	}
	switch c.MailMode {
	case "console":
	case "resend":
		if c.ResendAPIKey == "" {
			errs = append(errs, errors.New("RESEND_API_KEY must be set when MAIL_MODE=resend"))
		}
		if _, err := mail.ParseAddress(c.MailFrom); err != nil {
			errs = append(errs, errors.New(`MAIL_FROM must be an address such as "Drive Equals Balance <no-reply@your-domain>" when MAIL_MODE=resend`))
		}
	default:
		errs = append(errs, fmt.Errorf("MAIL_MODE must be console or resend, not %q", c.MailMode))
	}
	if c.NeonAuthBaseURL != "" {
		if err := checkNeonAuthBaseURL(c.NeonAuthBaseURL, c.Dev()); err != nil {
			errs = append(errs, err)
		}
	}
	if !c.Dev() {
		if !strings.HasPrefix(c.PublicOrigin, "https://") {
			errs = append(errs, errors.New("PUBLIC_ORIGIN must be https outside development"))
		}
		if !strings.HasPrefix(c.MailAssetOrigin, "https://") {
			errs = append(errs, errors.New("MAIL_ASSET_ORIGIN must be https outside development"))
		}
		if !c.CookieSecure {
			errs = append(errs, errors.New("COOKIE_SECURE must be true outside development"))
		}
		if c.MailMode == "console" {
			errs = append(errs, errors.New("MAIL_MODE=console is for development only"))
		}
		if len(c.CronSecret) < 16 {
			errs = append(errs, errors.New("CRON_SECRET must be set (16+ characters) outside development, for the scheduled cleanup"))
		}
		if len(c.ServerSecret) < 32 || string(c.ServerSecret) == devSecret {
			errs = append(errs, errors.New("SERVER_SECRET must be set (32+ bytes) outside development"))
		}
		if err := checkDatabaseURL(c.DatabaseURL); err != nil {
			errs = append(errs, err)
		}
	}
	return errors.Join(errs...)
}

// ValidateServe is the extra check for serving the API (not for migrate, seed or invite, so the
// Vercel build's migrate step runs without it): NEON_AUTH_BASE_URL must be set, or no member
// token could be verified. Its format is already checked by Validate whenever it is present.
//
// It also checks the Neon admin settings (checkNeonAdmin), which only serving uses, so a bad
// NEON_API_URL or a non-ep… Auth host never stops migrate.
func (c Config) ValidateServe() error {
	var errs []error
	if c.NeonAuthBaseURL == "" {
		errs = append(errs, errors.New("NEON_AUTH_BASE_URL must be set to serve the API (the Neon Auth URL of this branch, from the Neon console)"))
	}
	if err := c.checkNeonAdmin(); err != nil {
		errs = append(errs, err)
	}
	return errors.Join(errs...)
}

// NeonAdminConfigured reports whether Go can delete Neon Auth users (account deletion): both
// NEON_API_KEY and NEON_PROJECT_ID are set. Without them DELETE /api/account/data answers 503.
func (c Config) NeonAdminConfigured() bool { return c.NeonAPIKey != "" && c.NeonProjectID != "" }

// checkNeonAdmin checks NEON_API_URL (http(s), https outside development) and, when the admin API
// is configured, that NEON_AUTH_BASE_URL's host starts with the ep-… endpoint id the branch is
// found from. No value is echoed in the errors.
func (c Config) checkNeonAdmin() error {
	var errs []error
	u, err := url.Parse(c.NeonAPIURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil {
		errs = append(errs, errors.New("NEON_API_URL must be an http(s) URL such as "+DefaultNeonAPIURL))
	} else if !c.Dev() && u.Scheme != "https" {
		errs = append(errs, errors.New("NEON_API_URL must be https outside development"))
	}
	if c.NeonAdminConfigured() && c.NeonAuthBaseURL != "" {
		if a, err := url.Parse(c.NeonAuthBaseURL); err == nil && a.Host != "" {
			label, _, _ := strings.Cut(a.Hostname(), ".")
			if !strings.HasPrefix(label, "ep-") {
				errs = append(errs, errors.New("NEON_AUTH_BASE_URL's host must start with the branch's ep-… endpoint id when NEON_API_KEY is set (account deletion finds the branch from it)"))
			}
		}
	}
	return errors.Join(errs...)
}

// checkNeonAuthBaseURL checks a NEON_AUTH_BASE_URL that is present: an http(s) URL with a host,
// no credentials, and https outside development. The value is never echoed in the error.
func checkNeonAuthBaseURL(raw string, dev bool) error {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil {
		return errors.New("NEON_AUTH_BASE_URL must be an http(s) URL: the branch's Auth URL from the Neon console")
	}
	if !dev && u.Scheme != "https" {
		return errors.New("NEON_AUTH_BASE_URL must be https outside development")
	}
	return nil
}

// checkDatabaseURL refuses, outside development, a missing DATABASE_URL or one that allows a
// plaintext connection: sslmode must be require, verify-ca or verify-full (libpq's default,
// prefer, silently falls back to plaintext, and so do allow and disable).
func checkDatabaseURL(raw string) error {
	if raw == "" {
		return errors.New("DATABASE_URL must be set outside development")
	}
	mode := ""
	if u, err := url.Parse(raw); err == nil && u.Scheme != "" {
		mode = u.Query().Get("sslmode")
	} else {
		for _, kv := range strings.Fields(raw) { // key=value form
			if k, v, ok := strings.Cut(kv, "="); ok && k == "sslmode" {
				mode = strings.Trim(v, "'")
			}
		}
	}
	switch mode {
	case "require", "verify-ca", "verify-full":
		return nil
	case "":
		return errors.New("DATABASE_URL must set sslmode=require (or verify-ca/verify-full) outside development")
	default:
		return fmt.Errorf("DATABASE_URL sslmode=%s is not allowed outside development (use require, verify-ca or verify-full)", mode)
	}
}

// SubKey derives a purpose-specific key from SERVER_SECRET, so one secret feeds the mail quota
// keys and audit IP hashes without reusing a key across purposes.
func (c Config) SubKey(purpose string) []byte {
	h := sha256.New()
	h.Write([]byte("deb/" + purpose + "/"))
	h.Write(c.ServerSecret)
	return h.Sum(nil)
}
