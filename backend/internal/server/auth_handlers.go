package server

import (
	"context"
	"crypto/hmac"
	"database/sql"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) Me(w http.ResponseWriter, r *http.Request) {
	p, err := api.CurrentUser(r.Context())
	if err != nil {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	u, err := s.userByID(r.Context(), s.db, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u == nil {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	tiers, err := s.activeTiers(r.Context(), u.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var reauthUntil *string
	if until := p.LastAuthAt.Add(stepUpWindow); !p.LastAuthAt.IsZero() && until.After(s.now()) {
		reauthUntil = api.TimePtr(until)
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": u.JSON(), "tiers": tiers, "reauthUntil": reauthUntil})
}

func (s *Server) AuthConfig(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]any{
		"signUp":            s.cfg.SignupMode,
		"passwordMinLength": s.policy.Min,
		"passwordMaxLength": s.policy.Max,
		"methods":           []string{"password"},
		"turnstileSiteKey":  nil,
	})
}

var accepted = map[string]bool{"ok": true}

// SignUp always answers 202 {"ok":true} once the input is valid: new, unverified and verified
// emails are indistinguishable. The password is hashed on every path so timing matches too.
func (s *Server) SignUp(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string  `json:"email"`
		Password string  `json:"password"`
		Name     *string `json:"name"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	display, norm, ok := normEmail(in.Email)
	name, nameOK := cleanName(in.Name)
	if !ok || !nameOK || in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	if reasons := s.policy.Check(in.Password, norm); len(reasons) > 0 {
		api.WeakPassword(w, reasons, s.policy.Min)
		return
	}
	if !s.allow(w, r, "sign-up") {
		return
	}
	ctx := r.Context()
	hash, err := s.hasher.Hash(ctx, in.Password)
	if errors.Is(err, auth.ErrBusy) {
		api.RateLimited(w, time.Second)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	u, err := s.userByEmail(ctx, s.db, norm)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	switch {
	case u == nil:
		id := newID("usr")
		now := ms(s.now())
		err := s.withTx(ctx, func(tx *sql.Tx) error {
			if _, err := tx.ExecContext(ctx, `INSERT INTO users (id, email, email_norm, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
				id, display, norm, name, now, now); err != nil {
				return err
			}
			_, err := tx.ExecContext(ctx, `INSERT INTO password_credentials (user_id, hash, updated_at) VALUES (?, ?, ?)`, id, hash, now)
			return err
		})
		if err != nil {
			if strings.Contains(err.Error(), "UNIQUE") { // a concurrent sign-up for the same address won
				api.WriteJSON(w, http.StatusAccepted, accepted)
				return
			}
			s.fail(w, r, err)
			return
		}
		s.audit(r, id, "signup.created")
		invited, err := s.invited(ctx, norm)
		if err != nil {
			s.fail(w, r, err)
			return
		}
		if !invited {
			// Invite mode: the account stays pending and the email says sign-up is invite-only.
			// A code is still issued (not sent), so verify behaves the same and answers signup_closed.
			if _, err := s.issueVerifyCode(ctx, id); err != nil {
				s.fail(w, r, err)
				return
			}
			s.sendLimited(ctx, norm, func() (mail.Message, error) { return mail.InviteOnly(display), nil })
			break
		}
		s.sendVerifyCode(ctx, id, display, norm)
	case !u.verified():
		// Replace the pending password, so whoever controls the inbox decides it (a squatter can't
		// pre-register an address and keep it).
		if _, err := s.db.ExecContext(ctx, `INSERT INTO password_credentials (user_id, hash, updated_at) VALUES (?, ?, ?)
			ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, updated_at = excluded.updated_at`, u.ID, hash, ms(s.now())); err != nil {
			s.fail(w, r, err)
			return
		}
		s.sendVerifyCode(ctx, u.ID, u.Email, norm)
	default:
		// Verified account: the submitted password is discarded and the owner is told.
		s.audit(r, u.ID, "signup.duplicate")
		s.sendLimited(ctx, norm, func() (mail.Message, error) { return mail.AlreadyRegistered(u.Email, s.cfg.PublicOrigin), nil })
	}
	api.WriteJSON(w, http.StatusAccepted, accepted)
}

func (s *Server) sendVerifyCode(ctx context.Context, userID, to, norm string) {
	s.sendLimited(ctx, norm, func() (mail.Message, error) {
		code, err := s.issueVerifyCode(ctx, userID)
		return mail.VerifyCode(to, code), err
	})
}

// invited reports whether sign-up is open or the address is on the invite list.
func (s *Server) invited(ctx context.Context, norm string) (bool, error) {
	if s.cfg.SignupMode != "invite" {
		return true, nil
	}
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM invites WHERE email_norm = ?`, norm).Scan(&n)
	return n > 0, err
}

func isSixDigits(s string) bool {
	if len(s) != 6 {
		return false
	}
	for _, c := range s {
		if c < '0' || c > '9' {
			return false
		}
	}
	return true
}

// VerifyEmail checks the 6-digit code. Each code allows verifyMaxAttempts tries and is single use.
// Every failure is the same 400 invalid_token.
func (s *Server) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
		Code  string `json:"code"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	_, norm, ok := normEmail(in.Email)
	if !ok {
		api.InvalidRequest(w)
		return
	}
	if !s.allow(w, r, "verify") {
		return
	}
	code := strings.TrimSpace(in.Code)
	if !isSixDigits(code) {
		api.InvalidToken(w)
		return
	}
	ctx := r.Context()
	u, err := s.userByEmail(ctx, s.db, norm)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u == nil || u.verified() {
		api.InvalidToken(w)
		return
	}
	var tokID string
	var stored []byte
	var attempts int
	var expires int64
	err = s.db.QueryRowContext(ctx, `SELECT id, token_hash, attempts, expires_at FROM email_tokens
		WHERE user_id = ? AND purpose = 'verify_email' AND used_at IS NULL ORDER BY created_at DESC LIMIT 1`, u.ID).
		Scan(&tokID, &stored, &attempts, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		api.InvalidToken(w)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if attempts >= verifyMaxAttempts || !s.now().Before(fromMS(expires)) {
		api.InvalidToken(w)
		return
	}
	// Count the attempt before comparing, atomically, so parallel guesses can't exceed the limit.
	res, err := s.db.ExecContext(ctx, `UPDATE email_tokens SET attempts = attempts + 1 WHERE id = ? AND attempts < ? AND used_at IS NULL`, tokID, verifyMaxAttempts)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if n, _ := res.RowsAffected(); n != 1 {
		api.InvalidToken(w)
		return
	}
	if !hmac.Equal(stored, s.codeHash(tokID, code)) {
		s.audit(r, u.ID, "verify.failed")
		api.InvalidToken(w)
		return
	}
	invited, err := s.invited(ctx, norm)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if !invited {
		_, _ = s.db.ExecContext(ctx, `UPDATE email_tokens SET used_at = ? WHERE id = ?`, ms(s.now()), tokID)
		s.audit(r, u.ID, "signup.closed")
		api.SignupClosed(w)
		return
	}
	var token string
	var expiresAt time.Time
	err = s.withTx(ctx, func(tx *sql.Tx) error {
		now := ms(s.now())
		res, err := tx.ExecContext(ctx, `UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL`, now, tokID)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return errStale
		}
		if _, err := tx.ExecContext(ctx, `UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?`, now, now, u.ID); err != nil {
			return err
		}
		if err := s.grantMember(ctx, tx, u.ID); err != nil {
			return err
		}
		token, expiresAt, err = s.createSession(ctx, tx, r, u.ID, false)
		return err
	})
	if errors.Is(err, errStale) {
		api.InvalidToken(w)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, u.ID, "signup.verified")
	s.cookies.Set(w, token, expiresAt, s.now())
	u, err = s.userByID(ctx, s.db, u.ID)
	if err != nil || u == nil {
		s.fail(w, r, errors.Join(err, errors.New("user vanished")))
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": u.JSON()})
}

func (s *Server) ResendVerification(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	_, norm, ok := normEmail(in.Email)
	if !ok {
		api.InvalidRequest(w)
		return
	}
	if !s.allow(w, r, "resend") {
		return
	}
	ctx := r.Context()
	u, err := s.userByEmail(ctx, s.db, norm)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u != nil && !u.verified() {
		if invited, err := s.invited(ctx, norm); err == nil && invited {
			s.sendVerifyCode(ctx, u.ID, u.Email, norm)
		}
	}
	api.WriteJSON(w, http.StatusAccepted, accepted)
}

// pwResult is the outcome of checkPassword.
type pwResult int

const (
	pwOK pwResult = iota
	pwWrong
	pwThrottled
	pwBusy
)

// checkPassword verifies a password with throttling. u may be nil (unknown email): the dummy hash is
// checked instead and the failure is counted against the same HMAC key, so the response, timing
// and lock behave identically whether or not the account exists.
func (s *Server) checkPassword(r *http.Request, u *userRow, norm, password string) (pwResult, time.Duration, bool, error) {
	ctx := r.Context()
	acct, ip := s.accountKey(norm), s.ipKey(api.ClientIP(r))
	wa, err := s.throttleWait(ctx, acct, accountDecay)
	if err != nil {
		return 0, 0, false, err
	}
	wi, err := s.throttleWait(ctx, ip, ipDecay)
	if err != nil {
		return 0, 0, false, err
	}
	if wait := max(wa, wi); wait > 0 {
		if u != nil {
			s.audit(r, u.ID, "signin.throttled")
		}
		return pwThrottled, wait, false, nil
	}

	ok, rehash := false, false
	if u == nil || !u.Hash.Valid {
		s.dummyVerifies.Add(1)
		err = s.hasher.VerifyDummy(ctx, password)
	} else {
		ok, rehash, err = s.hasher.Verify(ctx, u.Hash.String, password)
	}
	if errors.Is(err, auth.ErrBusy) {
		return pwBusy, time.Second, false, nil
	}
	if err != nil {
		return 0, 0, false, err
	}
	if !ok {
		locked, err := s.throttleFail(ctx, acct, accountDecay, lockAfter)
		if err != nil {
			return 0, 0, false, err
		}
		if _, err := s.throttleFail(ctx, ip, ipDecay, 0); err != nil {
			return 0, 0, false, err
		}
		if u != nil {
			s.audit(r, u.ID, "signin.failed")
			if locked {
				s.audit(r, u.ID, "signin.locked")
				s.send(ctx, mail.AccountLocked(u.Email, s.cfg.PublicOrigin))
			}
		} else {
			s.audit(r, "", "signin.failed")
		}
		return pwWrong, 0, false, nil
	}
	if err := s.throttleClear(ctx, acct); err != nil {
		return 0, 0, false, err
	}
	return pwOK, 0, rehash, nil
}

func (s *Server) rehash(ctx context.Context, userID, password string) {
	hash, err := s.hasher.Hash(ctx, password)
	if err == nil {
		_, err = s.db.ExecContext(ctx, `UPDATE password_credentials SET hash = ?, updated_at = ? WHERE user_id = ?`, hash, ms(s.now()), userID)
	}
	if err != nil {
		// Not fatal: the old hash still works and we'll try again next time.
		log.Printf("rehash: %v", err)
	}
}

func (s *Server) SignIn(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	_, norm, ok := normEmail(in.Email)
	if !ok || in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	if !s.allow(w, r, "sign-in") {
		return
	}
	ctx := r.Context()
	u, err := s.userByEmail(ctx, s.db, norm)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	res, wait, needsRehash, err := s.checkPassword(r, u, norm, in.Password)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	switch res {
	case pwThrottled, pwBusy:
		api.RateLimited(w, wait)
		return
	case pwWrong:
		api.InvalidCredentials(w)
		return
	}
	if needsRehash {
		s.rehash(ctx, u.ID, in.Password)
	}
	if !u.verified() {
		// Only someone who knows the password learns the account exists.
		if invited, err := s.invited(ctx, norm); err == nil && invited {
			s.sendVerifyCode(ctx, u.ID, u.Email, norm)
		}
		api.EmailNotVerified(w)
		return
	}
	token, expires, err := s.createSession(ctx, s.db, r, u.ID, true)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, u.ID, "signin.password")
	s.cookies.Set(w, token, expires, s.now())
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": u.JSON()})
}

// SignOut revokes the current session, if any, and clears the cookies. It is idempotent.
func (s *Server) SignOut(w http.ResponseWriter, r *http.Request) {
	if p, err := api.CurrentUser(r.Context()); err == nil {
		if _, err := s.db.ExecContext(r.Context(), `DELETE FROM sessions WHERE id = ?`, p.SessionID); err != nil {
			s.fail(w, r, err)
			return
		}
		s.audit(r, p.UserID, "session.revoked")
	}
	s.cookies.Clear(w)
	api.NoContent(w)
}

// ForgotPassword always answers 202. Verified accounts get a reset link; unverified ones get a new
// verification code instead.
func (s *Server) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	_, norm, ok := normEmail(in.Email)
	if !ok {
		api.InvalidRequest(w)
		return
	}
	if !s.allow(w, r, "forgot") {
		return
	}
	ctx := r.Context()
	u, err := s.userByEmail(ctx, s.db, norm)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	switch {
	case u == nil:
	case !u.verified():
		if invited, err := s.invited(ctx, norm); err == nil && invited {
			s.sendVerifyCode(ctx, u.ID, u.Email, norm)
		}
	default:
		s.audit(r, u.ID, "password.reset_requested")
		s.sendLimited(ctx, norm, func() (mail.Message, error) {
			token, err := s.issueResetToken(ctx, u.ID)
			return mail.ResetLink(u.Email, s.resetLink(token)), err
		})
	}
	api.WriteJSON(w, http.StatusAccepted, accepted)
}

// ResetPassword sets a new password with a single-use token, revokes every session, clears the
// throttle and lock, and signs the user in with a fresh session.
func (s *Server) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Token == "" || in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	if !s.allow(w, r, "reset") {
		return
	}
	ctx := r.Context()
	var tokID, userID string
	var expires int64
	var used sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT id, user_id, expires_at, used_at FROM email_tokens WHERE token_hash = ? AND purpose = 'reset_password'`,
		sha(in.Token)).Scan(&tokID, &userID, &expires, &used)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && (used.Valid || !s.now().Before(fromMS(expires)))) {
		api.InvalidToken(w)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	u, err := s.userByID(ctx, s.db, userID)
	if err != nil || u == nil {
		s.fail(w, r, errors.Join(err, errors.New("reset token without user")))
		return
	}
	// The policy runs before the token is used, so a weak password can be retried with the same link.
	if reasons := s.policy.Check(in.Password, u.EmailNorm); len(reasons) > 0 {
		api.WeakPassword(w, reasons, s.policy.Min)
		return
	}
	hash, err := s.hasher.Hash(ctx, in.Password)
	if errors.Is(err, auth.ErrBusy) {
		api.RateLimited(w, time.Second)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var token string
	var sessExp time.Time
	err = s.withTx(ctx, func(tx *sql.Tx) error {
		now := ms(s.now())
		res, err := tx.ExecContext(ctx, `UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL`, now, tokID)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return errStale
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO password_credentials (user_id, hash, updated_at) VALUES (?, ?, ?)
			ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, updated_at = excluded.updated_at`, u.ID, hash, now); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?`, now, now, u.ID); err != nil {
			return err
		}
		if err := s.grantMember(ctx, tx, u.ID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, u.ID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL`, now, u.ID); err != nil {
			return err
		}
		token, sessExp, err = s.createSession(ctx, tx, r, u.ID, true)
		return err
	})
	if errors.Is(err, errStale) {
		api.InvalidToken(w)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if err := s.throttleClear(ctx, s.accountKey(u.EmailNorm)); err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, u.ID, "password.reset")
	s.send(ctx, mail.PasswordChanged(u.Email))
	s.cookies.Set(w, token, sessExp, s.now())
	u, err = s.userByID(ctx, s.db, u.ID)
	if err != nil || u == nil {
		s.fail(w, r, errors.Join(err, errors.New("user vanished")))
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": u.JSON()})
}
