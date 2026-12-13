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

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
)

// Config is the server configuration. See backend/README.md for every variable.
type Config struct {
	Env                string // development | staging | production
	Port               string
	PublicOrigin       string
	ExtraOrigins       []string // a Vercel preview's own URLs, also accepted as Origin
	CronSecret         string   // bearer token Vercel's scheduler sends to /api/internal/cleanup
	DatabaseURL        string   // Postgres connection URL
	SessionCookie      string
	CookieSecure       bool
	MailMode           string // console | resend
	MailFrom           string // From address for resend, on a domain verified in Resend
	ResendAPIKey       string
	Argon2             auth.Params
	HashConcurrency    int
	PasswordMin        int
	PasswordMax        int
	SignupMode         string // open | invite
	ServerSecret       []byte
	TrustProxy         bool
	RateLimitPerMinute int
}

// Dev reports whether this is a development build.
func (c Config) Dev() bool { return c.Env == "development" }

// DevDatabaseURL is the development default for DATABASE_URL: the local Homebrew Postgres as the
// current OS user.
const DevDatabaseURL = "postgres://localhost:5432/deb_dev?sslmode=disable"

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
	intv := func(k string, def int) int {
		s := get(k, "")
		if s == "" {
			return def
		}
		n, err := strconv.Atoi(s)
		if err != nil || n < 0 {
			errs = append(errs, fmt.Errorf("%s: not a non-negative integer: %q", k, s))
			return def
		}
		return n
	}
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
	c.CronSecret = get("CRON_SECRET", "")
	defDB := ""
	if dev {
		defDB = DevDatabaseURL
	}
	c.DatabaseURL = get("DATABASE_URL", defDB)
	c.CookieSecure = boolv("COOKIE_SECURE", !dev)
	defCookie := "__Host-deb_session"
	if !c.CookieSecure {
		defCookie = "deb_session"
	}
	c.SessionCookie = get("SESSION_COOKIE", defCookie)
	c.MailMode = get("MAIL_MODE", "console")
	c.MailFrom = get("MAIL_FROM", "")
	c.ResendAPIKey = get("RESEND_API_KEY", "")
	c.Argon2 = auth.Params{
		Memory:  uint32(intv("ARGON2_M", int(auth.DefaultParams.Memory))),
		Time:    uint32(intv("ARGON2_T", int(auth.DefaultParams.Time))),
		Threads: uint8(intv("ARGON2_P", int(auth.DefaultParams.Threads))),
	}
	c.HashConcurrency = intv("HASH_CONCURRENCY", 4)
	c.PasswordMin = intv("PASSWORD_MIN", auth.DefaultPolicy.Min)
	c.PasswordMax = intv("PASSWORD_MAX", auth.DefaultPolicy.Max)
	c.SignupMode = get("SIGNUP_MODE", "open")
	c.TrustProxy = boolv("TRUST_PROXY", dev)
	c.RateLimitPerMinute = intv("RATE_LIMIT_PER_MINUTE", 30)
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
	if c.PasswordMin < 8 || c.PasswordMax < 64 || c.PasswordMax < c.PasswordMin {
		errs = append(errs, errors.New("PASSWORD_MIN must be at least 8 and PASSWORD_MAX at least 64 and above the minimum"))
	}
	if c.Argon2.Memory < 8*uint32(max(c.Argon2.Threads, 1)) || c.Argon2.Time < 1 || c.Argon2.Threads < 1 {
		errs = append(errs, errors.New("ARGON2_M/T/P are out of range"))
	}
	if !c.Dev() {
		if !strings.HasPrefix(c.PublicOrigin, "https://") {
			errs = append(errs, errors.New("PUBLIC_ORIGIN must be https outside development"))
		}
		if !c.CookieSecure || !strings.HasPrefix(c.SessionCookie, "__Host-") {
			errs = append(errs, errors.New("COOKIE_SECURE must be true and SESSION_COOKIE must start with __Host- outside development"))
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
		if c.Argon2.Memory < auth.DefaultParams.Memory || c.Argon2.Time < auth.DefaultParams.Time {
			errs = append(errs, errors.New("ARGON2 parameters below the OWASP minimum outside development"))
		}
	}
	return errors.Join(errs...)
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

// SubKey derives a purpose-specific key from SERVER_SECRET, so one secret feeds the throttle
// keys, code hashes and IP hashes without reusing a key across purposes.
func (c Config) SubKey(purpose string) []byte {
	h := sha256.New()
	h.Write([]byte("deb/" + purpose + "/"))
	h.Write(c.ServerSecret)
	return h.Sum(nil)
}
