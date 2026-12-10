// Package server is the real members API: SQLite-backed handlers for every route in
// internal/api's table.
package server

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"log"
	"net/http"
	"strings"
	"sync/atomic"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

// Policy constants (members-api.md "Decisions").
const (
	sessionIdle       = 30 * 24 * time.Hour
	sessionRefresh    = 7 * 24 * time.Hour // extend when less than this is left
	sessionAbsolute   = 90 * 24 * time.Hour
	lastSeenEvery     = 5 * time.Minute
	stepUpWindow      = 10 * time.Minute
	verifyCodeTTL     = 10 * time.Minute
	verifyMaxAttempts = 5
	resetTTL          = 30 * time.Minute
	mailPerHour       = 5
	throttleFrom      = 5  // failures before delays start
	lockAfter         = 10 // failures before the 15-minute lock
	lockFor           = 15 * time.Minute
	maxDelay          = 60 * time.Second
	accountDecay      = 24 * time.Hour   // failures older than this are forgotten (account keys)
	ipDecay           = 15 * time.Minute // same for IP keys
	auditRetention    = 365 * 24 * time.Hour
)

// Server implements api.Endpoints and api.SessionResolver.
type Server struct {
	cfg     config.Config
	db      *sql.DB
	mailer  mail.Mailer
	now     func() time.Time
	hasher  *auth.Hasher
	policy  auth.Policy
	cookies api.Cookies
	limiter *limiter

	keyThrottle []byte // HMAC key for throttle rows (email and IP)
	keyCode     []byte // HMAC key for 6-digit codes
	keyIP       []byte // HMAC key for audit IP hashes
	keyEmail    []byte // HMAC key for the per-address mail quota

	// dummyVerifies counts password checks against the dummy hash (unknown emails). Tests use it to
	// show the unknown-email path does the same work as a real check.
	dummyVerifies atomic.Int64
}

// Options configures New. Now and Mailer default to time.Now and a console mailer on stdout.
type Options struct {
	Config config.Config
	DB     *sql.DB
	Mailer mail.Mailer
	Now    func() time.Time
}

// New builds a server. The database must already be migrated.
func New(o Options) *Server {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Mailer == nil {
		o.Mailer = &mail.Console{W: log.Writer()}
	}
	c := o.Config
	return &Server{
		cfg:         c,
		db:          o.DB,
		mailer:      o.Mailer,
		now:         o.Now,
		hasher:      auth.NewHasher(c.Argon2, c.HashConcurrency),
		policy:      auth.Policy{Min: c.PasswordMin, Max: c.PasswordMax},
		cookies:     api.Cookies{Name: c.SessionCookie, Secure: c.CookieSecure},
		limiter:     newLimiter(c.RateLimitPerMinute),
		keyThrottle: c.SubKey("throttle"),
		keyCode:     c.SubKey("code"),
		keyIP:       c.SubKey("ip"),
		keyEmail:    c.SubKey("email"),
	}
}

// Handler returns the /api handler: the route table behind the deny-by-default middleware.
func (s *Server) Handler() http.Handler {
	return api.NewRouter(api.Routes(s), api.Options{
		PublicOrigin: s.cfg.PublicOrigin,
		Resolver:     s,
		StepUpWindow: stepUpWindow,
		TrustProxy:   s.cfg.TrustProxy,
		HSTS:         s.cfg.CookieSecure,
		Now:          s.now,
	})
}

// querier is satisfied by *sql.DB and *sql.Tx.
type querier interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

func ms(t time.Time) int64 { return t.UnixMilli() }

func fromMS(v int64) time.Time { return time.UnixMilli(v).UTC() }

func newID(prefix string) string { return prefix + "_" + strings.ToLower(rand.Text()) }

func mac(key []byte, parts ...string) []byte {
	m := hmac.New(sha256.New, key)
	m.Write([]byte(strings.Join(parts, "\x00")))
	return m.Sum(nil)
}

func sha(s string) []byte {
	h := sha256.Sum256([]byte(s))
	return h[:]
}

func (s *Server) accountKey(emailNorm string) []byte { return mac(s.keyThrottle, "email", emailNorm) }
func (s *Server) ipKey(ip string) []byte             { return mac(s.keyThrottle, "ip", ip) }

// fail logs an unexpected error and answers 500.
func (s *Server) fail(w http.ResponseWriter, r *http.Request, err error) {
	log.Printf("error %s %s: %v", r.Method, r.URL.Path, err)
	api.InternalError(w)
}

// withTx runs fn in a transaction.
func (s *Server) withTx(ctx context.Context, fn func(tx *sql.Tx) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		tx.Rollback()
		return err
	}
	return tx.Commit()
}

// errStale marks a lost race on a single-use row (a token used by a concurrent request).
var errStale = errors.New("stale")

// audit records a security event. It never fails the request.
func (s *Server) audit(r *http.Request, userID, event string) {
	var uid any
	if userID != "" {
		uid = userID
	}
	ipHash := hex.EncodeToString(mac(s.keyIP, api.ClientIP(r)))[:32]
	ua := r.UserAgent()
	if len(ua) > 200 {
		ua = ua[:200]
	}
	if _, err := s.db.ExecContext(context.WithoutCancel(r.Context()),
		`INSERT INTO audit_log (id, user_id, event, ip_hash, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		newID("aud"), uid, event, ipHash, ua, ms(s.now())); err != nil {
		log.Printf("audit %s: %v", event, err)
	}
}

// sendLimited sends the message built by build, unless the address has had mailPerHour emails in
// the last hour. build runs only when the quota allows (so a new code isn't issued, invalidating
// the previous one, when nothing will be sent). Errors are logged, never returned to the caller,
// so responses don't differ.
func (s *Server) sendLimited(ctx context.Context, emailNorm string, build func() (mail.Message, error)) {
	ctx = context.WithoutCancel(ctx)
	key := mac(s.keyEmail, emailNorm)
	now := s.now()
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM email_sends WHERE key = ? AND sent_at > ?`, key, ms(now.Add(-time.Hour))).Scan(&n); err != nil {
		log.Printf("mail quota: %v", err)
		return
	}
	if n >= mailPerHour {
		log.Printf("mail quota reached for an address; not sending")
		return
	}
	m, err := build()
	if err != nil {
		log.Printf("mail build: %v", err)
		return
	}
	if _, err := s.db.ExecContext(ctx, `INSERT INTO email_sends (key, sent_at) VALUES (?, ?)`, key, ms(now)); err != nil {
		log.Printf("mail quota insert: %v", err)
	}
	s.send(ctx, m)
}

// send sends a notification without the quota (password changed, locked, deleted).
func (s *Server) send(ctx context.Context, m mail.Message) {
	if err := s.mailer.Send(context.WithoutCancel(ctx), m); err != nil {
		log.Printf("mail send (%s): %v", m.Kind, err)
	}
}

// allow applies the in-process per-IP request limit for a public auth route. It writes 429 and
// returns false when the limit is reached.
func (s *Server) allow(w http.ResponseWriter, r *http.Request, bucket string) bool {
	ok, retry := s.limiter.allow(bucket+"|"+api.ClientIP(r), s.now())
	if !ok {
		api.RateLimited(w, retry)
	}
	return ok
}
