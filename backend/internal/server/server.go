// Package server is the real members API: Postgres-backed handlers (through ent) for every route
// in internal/api's table.
package server

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailsend"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
)

// Policy constants.
const (
	mailPerHour      = 5
	auditRetention   = 365 * 24 * time.Hour
	webhookRetention = 24 * time.Hour   // webhook_event rows (seen Neon event ids) older than this are pruned
	recentSignIn     = 10 * time.Minute // deleting an account needs a Neon session created this recently
)

// Server implements api.Endpoints and api.SessionResolver.
type Server struct {
	cfg      config.Config
	ent      *ent.Client
	mailer   mail.Mailer
	now      func() time.Time
	verifier *neonauth.Verifier
	admin    *neonauth.Admin // Neon's management API, to delete the Neon user; nil: account deletion off

	webhookSendTimeout time.Duration // bounds the Neon webhook's email send (tests shorten it)

	keyIP    []byte // HMAC key for audit IP hashes
	keyEmail []byte // HMAC key for the per-address mail quota
}

// Options configures New. Now and Mailer default to time.Now and a console mailer on stdout.
type Options struct {
	Config config.Config
	Client *ent.Client
	Mailer mail.Mailer
	Now    func() time.Time

	// NeonAdmin, if not nil, replaces the admin client New would build from the configuration
	// (tests point it at a fake Neon API).
	NeonAdmin *neonauth.Admin
}

// New builds a server. The database must already be migrated (go run . migrate). The Neon Auth
// verifier is built here, once, from NEON_AUTH_BASE_URL (its format checked by config.Load) with
// the verifier's own HTTP client and timeouts. Without the URL (migrate, seed and invite don't
// need it; serving requires it via Config.ValidateServe) there is no verifier and Resolve trusts
// no token. The Neon admin client (for deleting the Neon user) is built when NEON_API_KEY and
// NEON_PROJECT_ID are set; without it DELETE /api/account/data answers 503.
func New(o Options) *Server {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Mailer == nil {
		o.Mailer = &mail.Console{W: log.Writer()}
	}
	c := o.Config
	s := &Server{
		cfg:      c,
		ent:      o.Client,
		mailer:   o.Mailer,
		now:      o.Now,
		keyIP:    c.SubKey("ip"),
		keyEmail: c.SubKey("email"),

		webhookSendTimeout: webhookSendTimeout,
	}
	if c.NeonAuthBaseURL != "" {
		s.verifier = neonauth.NewVerifier(c.NeonAuthBaseURL, nil, o.Now)
	}
	s.admin = o.NeonAdmin
	if s.admin == nil && c.NeonAdminConfigured() && c.NeonAuthBaseURL != "" {
		s.admin = newAdmin(c, c.NeonAuthBaseURL)
	}
	return s
}

// newAdmin is the Neon admin client for the branch behind authBaseURL. On a Vercel preview it
// refuses the project's default (production) branch, so deleting answers 503 there.
func newAdmin(c config.Config, authBaseURL string) *neonauth.Admin {
	a := neonauth.NewAdmin(c.NeonAPIURL, c.NeonAPIKey, c.NeonProjectID, authBaseURL, nil)
	if c.Preview {
		a.RefuseDefaultBranch()
	}
	return a
}

// AccountDeletionEnabled reports whether DELETE /api/account/data can delete the Neon user (the
// Neon admin client is configured). Serving logs it once at startup.
func (s *Server) AccountDeletionEnabled() bool { return s.admin != nil }

// skipEnsureMember lists the Session routes that must not create a member first: deleting the
// member's data has nothing to do for a Neon user with no member row yet.
var skipEnsureMember = map[string]bool{"DELETE /api/account/data": true}

// Handler returns the /api handler: the route table behind the deny-by-default middleware. Every
// Session route (but those in skipEnsureMember) runs ensureMember before its handler, so a new
// Neon user's first request makes their member row, entitlement and signed_up audit.
func (s *Server) Handler() http.Handler {
	routes := api.Routes(s)
	for i, rt := range routes {
		if rt.Access == api.Session && !skipEnsureMember[rt.Key()] {
			routes[i].Handler = s.withMember(rt.Handler)
		}
	}
	return api.NewRouter(routes, api.Options{
		PublicOrigin: s.cfg.PublicOrigin,
		ExtraOrigins: s.cfg.ExtraOrigins,
		CronSecret:   s.cfg.CronSecret,
		Resolver:     s,
		TrustProxy:   s.cfg.TrustProxy,
		HSTS:         s.cfg.CookieSecure,
		Now:          s.now,
	})
}

func newID(prefix string) string { return prefix + "_" + strings.ToLower(rand.Text()) }

func mac(key []byte, parts ...string) []byte {
	m := hmac.New(sha256.New, key)
	m.Write([]byte(strings.Join(parts, "\x00")))
	return m.Sum(nil)
}

// fail logs an unexpected error and answers 500.
func (s *Server) fail(w http.ResponseWriter, r *http.Request, err error) {
	log.Printf("error %s %s: %v", r.Method, r.URL.Path, err)
	api.InternalError(w)
}

// withTx runs fn in an ent transaction: committed if fn returns nil, rolled back if it returns an
// error or panics.
func (s *Server) withTx(ctx context.Context, fn func(tx *ent.Tx) error) (err error) {
	tx, err := s.ent.Tx(ctx)
	if err != nil {
		return err
	}
	defer func() {
		if v := recover(); v != nil {
			tx.Rollback()
			panic(v)
		}
	}()
	if err := fn(tx); err != nil {
		if rerr := tx.Rollback(); rerr != nil {
			err = errors.Join(err, rerr)
		}
		return err
	}
	return tx.Commit()
}

// audit records a security event. It never fails the request.
func (s *Server) audit(r *http.Request, userID, event string) {
	ua := r.UserAgent()
	if len(ua) > 200 {
		ua = ua[:200]
	}
	c := s.ent.AuditLog.Create().
		SetID(newID("aud")).
		SetEvent(event).
		SetIPHash(hex.EncodeToString(mac(s.keyIP, api.ClientIP(r)))[:32]).
		SetUserAgent(ua).
		SetCreatedAt(s.now())
	if userID != "" {
		c.SetUserID(userID)
	}
	if err := c.Exec(context.WithoutCancel(r.Context())); err != nil {
		log.Printf("audit %s: %v", event, err)
	}
}

// sendLimited sends the message built by build, unless the address has had mailPerHour emails in
// the last hour. build runs only when the quota allows, inside the quota's transaction. Errors are
// logged, never returned to the caller, so responses don't differ.
func (s *Server) sendLimited(ctx context.Context, emailNorm string, build func(tx *ent.Tx) (mail.Message, error)) {
	if _, err := s.sendLimitedErr(ctx, emailNorm, 0, build); err != nil {
		log.Printf("mail: %v", err)
	}
}

// sendLimitedErr is sendLimited for callers that must know the outcome (the Neon webhook answers
// 503 so Neon retries): sent is false when the quota is used up, and err is a quota or send
// error. sendTimeout, if not zero, bounds the mailer call. A failed send still counts against the
// quota, so retries can't exceed it. Errors never carry the address or the message.
func (s *Server) sendLimitedErr(ctx context.Context, emailNorm string, sendTimeout time.Duration, build func(tx *ent.Tx) (mail.Message, error)) (sent bool, err error) {
	ctx = context.WithoutCancel(ctx)
	key := mac(s.keyEmail, emailNorm)
	var m mail.Message
	send := false
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		// Serialise count-then-insert per address. Under READ COMMITTED two requests at 4 of 5 would
		// otherwise both count 4 and both send. The lock is released at commit or rollback.
		// (Hand-written SQL: ent has no advisory-lock builder.)
		if _, err := tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock($1)`, quotaLockKey(key)); err != nil {
			return err
		}
		now := s.now()
		n, err := tx.EmailSend.Query().Where(emailsend.Key(key), emailsend.SentAtGT(now.Add(-time.Hour))).Count(ctx)
		if err != nil {
			return err
		}
		if n >= mailPerHour {
			log.Printf("mail quota reached for an address; not sending")
			return nil
		}
		if m, err = build(tx); err != nil {
			return fmt.Errorf("build: %w", err)
		}
		if err := tx.EmailSend.Create().SetKey(key).SetSentAt(now).Exec(ctx); err != nil {
			return err
		}
		send = true
		return nil
	})
	if err != nil {
		return false, fmt.Errorf("mail quota: %w", err)
	}
	if !send {
		return false, nil
	}
	if sendTimeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, sendTimeout)
		defer cancel()
	}
	if err := s.mailer.Send(ctx, m); err != nil {
		return false, fmt.Errorf("mail send (%s): %w", m.Kind, err)
	}
	return true, nil
}

// quotaLockKey maps an address's quota key to a pg_advisory_xact_lock key (its first 8 bytes). A
// collision with another address or lock only makes one wait briefly for the other.
func quotaLockKey(key []byte) int64 {
	return int64(binary.BigEndian.Uint64(key[:8]))
}

// send sends a notification without the quota (account deleted).
func (s *Server) send(ctx context.Context, m mail.Message) {
	if err := s.mailer.Send(context.WithoutCancel(ctx), m); err != nil {
		log.Printf("mail send (%s): %v", m.Kind, err)
	}
}
