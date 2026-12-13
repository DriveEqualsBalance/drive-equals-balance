package server

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailtoken"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/passwordcredential"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/session"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

// currentRow loads the signed-in user. It writes 401 if the session's user is gone.
func (s *Server) currentRow(w http.ResponseWriter, r *http.Request) (*api.Principal, *userRow, bool) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return nil, nil, false
	}
	u, err := s.userByID(r.Context(), s.ent, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return nil, nil, false
	}
	if u == nil {
		api.Unauthenticated(w)
		return nil, nil, false
	}
	return p, u, true
}

// passwordGate maps checkPassword results to responses. It returns true only for a correct password.
func (s *Server) passwordGate(w http.ResponseWriter, r *http.Request, u *userRow, password string) bool {
	res, wait, needsRehash, err := s.checkPassword(r, u, u.EmailNorm, password)
	if err != nil {
		s.fail(w, r, err)
		return false
	}
	switch res {
	case pwThrottled, pwBusy:
		api.RateLimited(w, wait)
		return false
	case pwWrong:
		api.InvalidCredentials(w)
		return false
	}
	if needsRehash {
		s.rehash(r.Context(), u.ID, password)
	}
	return true
}

// Reauth proves the password again, opening the step-up window for this session.
func (s *Server) Reauth(w http.ResponseWriter, r *http.Request) {
	p, u, ok := s.currentRow(w, r)
	if !ok {
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	if !s.passwordGate(w, r, u, in.Password) {
		return
	}
	now := s.now()
	if _, err := s.db.ExecContext(r.Context(), `UPDATE sessions SET last_auth_at = ? WHERE id = ?`, ms(now), p.SessionID); err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, u.ID, "reauth.password")
	api.WriteJSON(w, http.StatusOK, map[string]string{"reauthUntil": api.Time(now.Add(stepUpWindow))})
}

// ChangePassword takes the current password, sets the new one, revokes every other session and
// rotates the current one.
func (s *Server) ChangePassword(w http.ResponseWriter, r *http.Request) {
	_, u, ok := s.currentRow(w, r)
	if !ok {
		return
	}
	var in struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.CurrentPassword == "" || in.NewPassword == "" {
		api.InvalidRequest(w)
		return
	}
	if !s.passwordGate(w, r, u, in.CurrentPassword) {
		return
	}
	if reasons := s.policy.Check(in.NewPassword, u.EmailNorm); len(reasons) > 0 {
		api.WeakPassword(w, reasons, s.policy.Min)
		return
	}
	ctx := r.Context()
	hash, err := s.hasher.Hash(ctx, in.NewPassword)
	if errors.Is(err, auth.ErrBusy) {
		api.RateLimited(w, time.Second)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var token string
	var expires time.Time
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		now := s.now()
		if err := tx.PasswordCredential.Update().Where(passwordcredential.UserID(u.ID)).SetHash(hash).SetUpdatedAt(now).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Session.Delete().Where(session.UserID(u.ID)).Exec(ctx); err != nil {
			return err
		}
		if err := tx.EmailToken.Update().
			Where(emailtoken.UserID(u.ID), emailtoken.PurposeEQ(emailtoken.PurposeResetPassword), emailtoken.UsedAtIsNil()).
			SetUsedAt(now).
			Exec(ctx); err != nil {
			return err
		}
		var err error
		token, expires, err = s.createSession(ctx, tx.Client(), r, u.ID, true)
		return err
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, u.ID, "password.changed")
	s.send(ctx, mail.PasswordChanged(u.Email))
	s.cookies.Set(w, token, expires, s.now())
	api.NoContent(w)
}

// UpdateAccount sets the display name ({"name": "…"} or {"name": null}).
func (s *Server) UpdateAccount(w http.ResponseWriter, r *http.Request) {
	_, u, ok := s.currentRow(w, r)
	if !ok {
		return
	}
	var in map[string]json.RawMessage
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	raw, present := in["name"]
	if !present {
		api.InvalidRequest(w)
		return
	}
	var namePtr *string
	if string(raw) != "null" {
		var n string
		if err := json.Unmarshal(raw, &n); err != nil {
			api.InvalidRequest(w)
			return
		}
		namePtr = &n
	}
	name, ok := cleanName(namePtr)
	if !ok {
		api.InvalidRequest(w)
		return
	}
	ctx := r.Context()
	if _, err := s.db.ExecContext(ctx, `UPDATE users SET name = ?, updated_at = ? WHERE id = ?`, name, ms(s.now()), u.ID); err != nil {
		s.fail(w, r, err)
		return
	}
	u, err := s.userByID(ctx, s.ent, u.ID)
	if err != nil || u == nil {
		s.fail(w, r, errors.Join(err, errors.New("user vanished")))
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": u.JSON()})
}

// RevokeAllSessions signs out everywhere, including this browser.
func (s *Server) RevokeAllSessions(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	if _, err := s.db.ExecContext(r.Context(), `DELETE FROM sessions WHERE user_id = ?`, p.UserID); err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, p.UserID, "session.revoked_all")
	s.cookies.Clear(w)
	api.NoContent(w)
}

// DeleteAccount (step-up enforced by the router) deletes the user; foreign keys cascade to
// sessions, credentials, tokens, entitlements and progress. Audit rows are anonymised.
func (s *Server) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	_, u, ok := s.currentRow(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	err := s.withSQLTx(ctx, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, `UPDATE audit_log SET user_id = NULL, user_agent = NULL WHERE user_id = ?`, u.ID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM users WHERE id = ?`, u.ID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM login_throttle WHERE key = ?`, s.accountKey(u.EmailNorm)); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `DELETE FROM email_sends WHERE key = ?`, mac(s.keyEmail, u.EmailNorm))
		return err
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, "", "account.deleted")
	s.send(ctx, mail.AccountDeleted(u.Email))
	s.cookies.Clear(w)
	api.NoContent(w)
}
