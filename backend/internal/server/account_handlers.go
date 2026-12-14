package server

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/auditlog"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailsend"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/session"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Me returns the signed-in member and their tiers. Signed out, or signed in to Neon with no data
// here yet, it is {user: null}. reauthUntil is always null for now: Principal.SignedInAt is the
// JWT's iat, which every token refresh moves forward, so it can't show a recent sign-in. A later
// task sets it from Neon's real sign-in time; the field stays so the shape is stable.
func (s *Server) Me(w http.ResponseWriter, r *http.Request) {
	p, err := api.CurrentUser(r.Context())
	if err != nil {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	u, err := s.userByID(r.Context(), s.ent, p.UserID)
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
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": u.JSON(), "tiers": tiers, "reauthUntil": nil})
}

// currentRow loads the signed-in member's row. A verified token whose user has no row here yet
// gets 404 not_found (no account data yet), not 401: the token itself is fine.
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
		api.NotFound(w)
		return nil, nil, false
	}
	return p, u, true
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
	upd := s.ent.User.UpdateOneID(u.ID).SetUpdatedAt(s.now())
	if name != nil {
		upd.SetName(*name)
	} else {
		upd.ClearName()
	}
	if err := upd.Exec(ctx); err != nil {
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

// RevokeAllSessions deletes the member's rows in the old sessions table. Sign-in sessions now
// live in Neon Auth, so this no longer signs anyone out; the route goes in Task 5.
func (s *Server) RevokeAllSessions(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	if _, err := s.ent.Session.Delete().Where(session.UserID(p.UserID)).Exec(r.Context()); err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, p.UserID, "session.revoked_all")
	api.NoContent(w)
}

// DeleteAccount deletes the member's data here; foreign keys cascade to sessions, credentials,
// tokens, entitlements and progress. Audit rows are anonymised. With no data here it is a no-op
// (204), so a retry after success is harmless. It does not delete the Neon Auth user.
func (s *Server) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	u, err := s.userByID(r.Context(), s.ent, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u == nil {
		api.NoContent(w)
		return
	}
	ctx := r.Context()
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		if err := tx.AuditLog.Update().Where(auditlog.UserID(u.ID)).ClearUserID().ClearUserAgent().Exec(ctx); err != nil {
			return err
		}
		if err := tx.User.DeleteOneID(u.ID).Exec(ctx); err != nil { // cascades to every user_id row
			return err
		}
		_, err := tx.EmailSend.Delete().Where(emailsend.Key(mac(s.keyEmail, u.EmailNorm))).Exec(ctx)
		return err
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.audit(r, "", "account.deleted")
	s.send(ctx, mail.AccountDeleted(u.Email))
	api.NoContent(w)
}
