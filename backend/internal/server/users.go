package server

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

type userRow struct {
	ID         string
	Email      string
	EmailNorm  string
	Name       sql.NullString
	VerifiedAt sql.NullInt64
	CreatedAt  int64
	Hash       sql.NullString // password hash, if the user has a password
}

func (u *userRow) verified() bool { return u.VerifiedAt.Valid }

func (u *userRow) JSON() api.User {
	var name *string
	if u.Name.Valid {
		n := u.Name.String
		name = &n
	}
	return api.User{ID: u.ID, Email: u.Email, Name: name, EmailVerified: u.verified(), CreatedAt: api.Time(fromMS(u.CreatedAt))}
}

const userCols = `u.id, u.email, u.email_norm, u.name, u.email_verified_at, u.created_at, p.hash`

func scanUser(row *sql.Row) (*userRow, error) {
	var u userRow
	err := row.Scan(&u.ID, &u.Email, &u.EmailNorm, &u.Name, &u.VerifiedAt, &u.CreatedAt, &u.Hash)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *Server) userByEmail(ctx context.Context, q querier, norm string) (*userRow, error) {
	return scanUser(q.QueryRowContext(ctx, `SELECT `+userCols+` FROM users u LEFT JOIN password_credentials p ON p.user_id = u.id WHERE u.email_norm = ?`, norm))
}

func (s *Server) userByID(ctx context.Context, q querier, id string) (*userRow, error) {
	return scanUser(q.QueryRowContext(ctx, `SELECT `+userCols+` FROM users u LEFT JOIN password_credentials p ON p.user_id = u.id WHERE u.id = ?`, id))
}

// activeTiers lists the user's tiers whose entitlement is active now.
func (s *Server) activeTiers(ctx context.Context, userID string) ([]string, error) {
	now := ms(s.now())
	rows, err := s.db.QueryContext(ctx, `SELECT DISTINCT tier FROM entitlements
		WHERE user_id = ? AND starts_at <= ? AND (ends_at IS NULL OR ends_at > ?) ORDER BY tier`, userID, now, now)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tiers := []string{}
	for rows.Next() {
		var t string
		if err := rows.Scan(&t); err != nil {
			return nil, err
		}
		if content.Rank(t) > 0 {
			tiers = append(tiers, t)
		}
	}
	return tiers, rows.Err()
}

// grantMember gives the free member tier (once).
func (s *Server) grantMember(ctx context.Context, tx *sql.Tx, userID string) error {
	now := ms(s.now())
	_, err := tx.ExecContext(ctx, `INSERT INTO entitlements (id, user_id, tier, source, starts_at, created_at)
		SELECT ?, ?, 'member', 'signup', ?, ? WHERE NOT EXISTS (
			SELECT 1 FROM entitlements WHERE user_id = ? AND tier = 'member' AND source = 'signup')`,
		newID("ent"), userID, now, now, userID)
	return err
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

// cleanName validates a display name: trimmed, empty means none, at most 80 code points, no
// control characters.
func cleanName(in *string) (sql.NullString, bool) {
	if in == nil {
		return sql.NullString{}, true
	}
	n := strings.TrimSpace(*in)
	if n == "" {
		return sql.NullString{}, true
	}
	if !utf8.ValidString(n) || utf8.RuneCountInString(n) > 80 || strings.ContainsFunc(n, unicode.IsControl) {
		return sql.NullString{}, false
	}
	return sql.NullString{String: n, Valid: true}, true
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
func (s *Server) issueVerifyCode(ctx context.Context, userID string) (string, error) {
	code, err := randomCode()
	if err != nil {
		return "", err
	}
	err = s.withTx(ctx, func(tx *sql.Tx) error {
		now := s.now()
		if _, err := tx.ExecContext(ctx, `UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'verify_email' AND used_at IS NULL`, ms(now), userID); err != nil {
			return err
		}
		id := newID("evt")
		_, err := tx.ExecContext(ctx, `INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, created_at) VALUES (?, ?, 'verify_email', ?, ?, ?)`,
			id, userID, s.codeHash(id, code), ms(now.Add(verifyCodeTTL)), ms(now))
		return err
	})
	return code, err
}

// issueResetToken replaces any open reset token for the user and returns the new raw token.
func (s *Server) issueResetToken(ctx context.Context, userID string) (string, error) {
	token := randomToken()
	err := s.withTx(ctx, func(tx *sql.Tx) error {
		now := s.now()
		if _, err := tx.ExecContext(ctx, `UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'reset_password' AND used_at IS NULL`, ms(now), userID); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, created_at) VALUES (?, ?, 'reset_password', ?, ?, ?)`,
			newID("rst"), userID, sha(token), ms(now.Add(resetTTL)), ms(now))
		return err
	})
	return token, err
}

// resetLink is built from PUBLIC_ORIGIN only, never from the request's Host header.
func (s *Server) resetLink(token string) string {
	return s.cfg.PublicOrigin + "/reset-password/#token=" + token
}

// --- sessions ---

// createSession stores a new session and returns its raw token and expiry.
func (s *Server) createSession(ctx context.Context, q querier, r *http.Request, userID string, passwordProof bool) (string, time.Time, error) {
	token := randomToken()
	now := s.now()
	expires := now.Add(sessionIdle)
	var lastAuth any
	if passwordProof {
		lastAuth = ms(now)
	}
	ua := r.UserAgent()
	if len(ua) > 200 {
		ua = ua[:200]
	}
	_, err := q.ExecContext(ctx, `INSERT INTO sessions (id, token_hash, user_id, created_at, last_seen_at, expires_at, absolute_expires_at, last_auth_at, user_agent, ip_hash)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		newID("ses"), sha(token), userID, ms(now), ms(now), ms(expires), ms(now.Add(sessionAbsolute)), lastAuth, ua,
		fmt.Sprintf("%x", mac(s.keyIP, api.ClientIP(r)))[:32])
	return token, expires, err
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
	var id, userID string
	var expires, absolute, lastSeen int64
	var lastAuth sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT id, user_id, expires_at, absolute_expires_at, last_seen_at, last_auth_at FROM sessions WHERE token_hash = ?`,
		sha(token)).Scan(&id, &userID, &expires, &absolute, &lastSeen, &lastAuth)
	now := s.now()
	if err != nil || !now.Before(fromMS(expires)) || !now.Before(fromMS(absolute)) {
		if err == nil {
			_, _ = s.db.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, id)
		} else if !errors.Is(err, sql.ErrNoRows) {
			return nil // database trouble: treat as signed out, but don't clear the cookie
		}
		s.cookies.Clear(w)
		return nil
	}
	if fromMS(expires).Sub(now) < sessionRefresh {
		newExp := now.Add(sessionIdle)
		if abs := fromMS(absolute); newExp.After(abs) {
			newExp = abs
		}
		if _, err := s.db.ExecContext(ctx, `UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE id = ?`, ms(newExp), ms(now), id); err == nil {
			s.cookies.Set(w, token, newExp, now)
		}
	} else if now.Sub(fromMS(lastSeen)) > lastSeenEvery {
		_, _ = s.db.ExecContext(ctx, `UPDATE sessions SET last_seen_at = ? WHERE id = ?`, ms(now), id)
	}
	p := &api.Principal{UserID: userID, SessionID: id}
	if lastAuth.Valid {
		p.LastAuthAt = fromMS(lastAuth.Int64)
	}
	return p
}
