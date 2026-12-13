package server

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"math/big"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailtoken"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/entitlement"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/passwordcredential"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/session"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/user"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

type userRow struct {
	ID         string
	Email      string
	EmailNorm  string
	Name       *string
	VerifiedAt *time.Time
	CreatedAt  time.Time
	Hash       *string // password hash, if the user has a password
}

func (u *userRow) verified() bool { return u.VerifiedAt != nil }

func (u *userRow) JSON() api.User {
	var name *string
	if u.Name != nil {
		n := *u.Name
		name = &n
	}
	return api.User{ID: u.ID, Email: u.Email, Name: name, EmailVerified: u.verified(), CreatedAt: api.Time(u.CreatedAt)}
}

// toUserRow converts a user loaded with its password edge; not found is (nil, nil).
func toUserRow(u *ent.User, err error) (*userRow, error) {
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	row := &userRow{ID: u.ID, Email: u.Email, EmailNorm: u.EmailNorm, Name: u.Name, VerifiedAt: u.EmailVerifiedAt, CreatedAt: u.CreatedAt}
	if p := u.Edges.Password; p != nil {
		h := p.Hash
		row.Hash = &h
	}
	return row, nil
}

// userByEmail loads a user and their password hash by normalised email; nil if there is none.
// c is s.ent or a transaction's client.
func (s *Server) userByEmail(ctx context.Context, c *ent.Client, norm string) (*userRow, error) {
	return toUserRow(c.User.Query().Where(user.EmailNorm(norm)).WithPassword().Only(ctx))
}

// userByID loads a user and their password hash by id; nil if there is none.
func (s *Server) userByID(ctx context.Context, c *ent.Client, id string) (*userRow, error) {
	return toUserRow(c.User.Query().Where(user.ID(id)).WithPassword().Only(ctx))
}

// activeTiers lists the user's tiers whose entitlement is active now.
func (s *Server) activeTiers(ctx context.Context, userID string) ([]string, error) {
	now := s.now()
	all, err := s.ent.Entitlement.Query().
		Where(
			entitlement.UserID(userID),
			entitlement.StartsAtLTE(now),
			entitlement.Or(entitlement.EndsAtIsNil(), entitlement.EndsAtGT(now)),
		).
		Unique(true).
		Order(ent.Asc(entitlement.FieldTier)).
		Select(entitlement.FieldTier).
		Strings(ctx)
	if err != nil {
		return nil, err
	}
	tiers := []string{}
	for _, t := range all {
		if content.Rank(t) > 0 {
			tiers = append(tiers, t)
		}
	}
	return tiers, nil
}

// grantMember gives the free member tier (once).
func (s *Server) grantMember(ctx context.Context, tx *ent.Tx, userID string) error {
	has, err := tx.Entitlement.Query().
		Where(entitlement.UserID(userID), entitlement.Tier("member"), entitlement.Source("signup")).
		Exist(ctx)
	if err != nil || has {
		return err
	}
	now := s.now()
	return tx.Entitlement.Create().
		SetID(newID("ent")).
		SetUserID(userID).
		SetTier("member").
		SetSource("signup").
		SetStartsAt(now).
		SetCreatedAt(now).
		Exec(ctx)
}

// normEmail validates an address and returns it trimmed (for display) and lower-cased (for lookup).
func normEmail(in string) (display, norm string, ok bool) {
	display = strings.TrimSpace(in)
	if display == "" || len(display) > 254 || strings.ContainsFunc(display, unicode.IsSpace) {
		return "", "", false
	}
	addr, err := mail.ParseAddress(display)
	if err != nil || addr.Name != "" || addr.Address != display {
		return "", "", false
	}
	at := strings.LastIndex(display, "@")
	if at < 1 || !strings.Contains(display[at+1:], ".") || strings.HasSuffix(display, ".") {
		return "", "", false
	}
	return display, strings.ToLower(display), true
}

// cleanName validates a display name: trimmed, empty means none (nil), at most 80 code points,
// no control characters.
func cleanName(in *string) (*string, bool) {
	if in == nil {
		return nil, true
	}
	n := strings.TrimSpace(*in)
	if n == "" {
		return nil, true
	}
	if !utf8.ValidString(n) || utf8.RuneCountInString(n) > 80 || strings.ContainsFunc(n, unicode.IsControl) {
		return nil, false
	}
	return &n, true
}

func randomCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func randomToken() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand never fails on supported platforms
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

func (s *Server) codeHash(id, code string) []byte { return mac(s.keyCode, "verify_email", id, code) }

// issueVerifyCode replaces any open verify code for the user with a new one and returns it.
func (s *Server) issueVerifyCode(ctx context.Context, userID string) (code string, err error) {
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		code, err = s.issueVerifyCodeTx(ctx, tx, userID)
		return err
	})
	return code, err
}

// issueVerifyCodeTx is issueVerifyCode inside the caller's transaction.
func (s *Server) issueVerifyCodeTx(ctx context.Context, tx *ent.Tx, userID string) (string, error) {
	code, err := randomCode()
	if err != nil {
		return "", err
	}
	now := s.now()
	if err := tx.EmailToken.Update().
		Where(emailtoken.UserID(userID), emailtoken.PurposeEQ(emailtoken.PurposeVerifyEmail), emailtoken.UsedAtIsNil()).
		SetUsedAt(now).
		Exec(ctx); err != nil {
		return "", err
	}
	id := newID("evt")
	err = tx.EmailToken.Create().
		SetID(id).
		SetUserID(userID).
		SetPurpose(emailtoken.PurposeVerifyEmail).
		SetTokenHash(s.codeHash(id, code)).
		SetExpiresAt(now.Add(verifyCodeTTL)).
		SetCreatedAt(now).
		Exec(ctx)
	return code, err
}

// issueResetToken replaces any open reset token for the user and returns the new raw token.
func (s *Server) issueResetToken(ctx context.Context, userID string) (token string, err error) {
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		token, err = s.issueResetTokenTx(ctx, tx, userID)
		return err
	})
	return token, err
}

// issueResetTokenTx is issueResetToken inside the caller's transaction.
func (s *Server) issueResetTokenTx(ctx context.Context, tx *ent.Tx, userID string) (string, error) {
	token := randomToken()
	now := s.now()
	if err := tx.EmailToken.Update().
		Where(emailtoken.UserID(userID), emailtoken.PurposeEQ(emailtoken.PurposeResetPassword), emailtoken.UsedAtIsNil()).
		SetUsedAt(now).
		Exec(ctx); err != nil {
		return "", err
	}
	err := tx.EmailToken.Create().
		SetID(newID("rst")).
		SetUserID(userID).
		SetPurpose(emailtoken.PurposeResetPassword).
		SetTokenHash(sha(token)).
		SetExpiresAt(now.Add(resetTTL)).
		SetCreatedAt(now).
		Exec(ctx)
	return token, err
}

// resetLink is built from PUBLIC_ORIGIN only, never from the request's Host header.
func (s *Server) resetLink(token string) string {
	return s.cfg.PublicOrigin + "/reset-password/#token=" + token
}

// --- sessions ---

// createSession stores a new session and returns its raw token and expiry. c is s.ent or a
// transaction's client.
func (s *Server) createSession(ctx context.Context, c *ent.Client, r *http.Request, userID string, passwordProof bool) (string, time.Time, error) {
	token := randomToken()
	now := s.now()
	expires := now.Add(sessionIdle)
	ua := r.UserAgent()
	if len(ua) > 200 {
		ua = ua[:200]
	}
	create := c.Session.Create().
		SetID(newID("ses")).
		SetTokenHash(sha(token)).
		SetUserID(userID).
		SetCreatedAt(now).
		SetLastSeenAt(now).
		SetExpiresAt(expires).
		SetAbsoluteExpiresAt(now.Add(sessionAbsolute)).
		SetUserAgent(ua).
		SetIPHash(fmt.Sprintf("%x", mac(s.keyIP, api.ClientIP(r)))[:32])
	if passwordProof {
		create.SetLastAuthAt(now)
	}
	return token, expires, create.Exec(ctx)
}

// Resolve implements api.SessionResolver. It extends the sliding expiry when less than
// sessionRefresh is left (re-sending both cookies), and clears the cookies when the token is
// unknown, expired or revoked.
func (s *Server) Resolve(w http.ResponseWriter, r *http.Request) *api.Principal {
	token := s.cookies.Token(r)
	if token == "" {
		return nil
	}
	ctx := r.Context()
	sess, err := s.ent.Session.Query().Where(session.TokenHash(sha(token))).Only(ctx)
	now := s.now()
	if err != nil || !now.Before(sess.ExpiresAt) || !now.Before(sess.AbsoluteExpiresAt) {
		if err == nil {
			_ = s.ent.Session.DeleteOneID(sess.ID).Exec(ctx)
		} else if !ent.IsNotFound(err) {
			return nil // database trouble: treat as signed out, but don't clear the cookie
		}
		s.cookies.Clear(w)
		return nil
	}
	// Updates are by id only: if the session was revoked meanwhile they touch no row (nothing is
	// re-created), and the cookie is only extended when the row was.
	if sess.ExpiresAt.Sub(now) < sessionRefresh {
		newExp := now.Add(sessionIdle)
		if newExp.After(sess.AbsoluteExpiresAt) {
			newExp = sess.AbsoluteExpiresAt
		}
		n, err := s.ent.Session.Update().Where(session.ID(sess.ID)).SetExpiresAt(newExp).SetLastSeenAt(now).Save(ctx)
		if err == nil && n == 1 {
			s.cookies.Set(w, token, newExp, now)
		}
	} else if now.Sub(sess.LastSeenAt) > lastSeenEvery {
		_ = s.ent.Session.Update().Where(session.ID(sess.ID)).SetLastSeenAt(now).Exec(ctx)
	}
	p := &api.Principal{UserID: sess.UserID, SessionID: sess.ID}
	if sess.LastAuthAt != nil {
		p.LastAuthAt = *sess.LastAuthAt
	}
	return p
}

// useToken marks an email token used, inside tx. It returns errStale unless this call is the one
// that used it (a concurrent request may have won): the conditional update is the single-use
// guarantee under READ COMMITTED.
func (s *Server) useToken(ctx context.Context, tx *ent.Tx, id string) error {
	n, err := tx.EmailToken.Update().Where(emailtoken.ID(id), emailtoken.UsedAtIsNil()).SetUsedAt(s.now()).Save(ctx)
	if err != nil {
		return err
	}
	if n != 1 {
		return errStale
	}
	return nil
}

// setPassword stores the user's password hash, creating the credential row or replacing it.
// c is s.ent or a transaction's client.
func (s *Server) setPassword(ctx context.Context, c *ent.Client, userID, hash string, now time.Time) error {
	return c.PasswordCredential.Create().
		SetUserID(userID).
		SetHash(hash).
		SetUpdatedAt(now).
		OnConflictColumns(passwordcredential.FieldUserID).
		Update(func(u *ent.PasswordCredentialUpsert) {
			u.UpdateHash()
			u.UpdateUpdatedAt()
		}).
		Exec(ctx)
}
