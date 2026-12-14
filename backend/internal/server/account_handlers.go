package server

import (
	"errors"
	"net/http"
	"strings"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/auditlog"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailsend"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/entitlement"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/member"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/progress"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Me returns the signed-in member (from Neon Auth's user table) and their tiers. Signed out, or
// with a token whose user isn't in neon_auth."user" (deleted, or another branch's data), it is
// {user: null}. Otherwise it counts as the member's first request if it is one (ensureMember), so
// a new member's tiers are right on the first page. createdAt is when they became a member here.
// reauthUntil is always null for now: Principal.SignedInAt is the JWT's iat, which every token
// refresh moves forward, so it can't show a recent sign-in. The field stays so the shape is stable.
func (s *Server) Me(w http.ResponseWriter, r *http.Request) {
	p, err := api.CurrentUser(r.Context())
	if err != nil {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	ctx := r.Context()
	u, err := s.neonUser(ctx, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u == nil {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	// Either may find the user gone if they were deleted just now (here or in Neon): signed out.
	if err := s.ensureMember(ctx, u.ID); errors.Is(err, errNoNeonUser) {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	} else if err != nil {
		s.fail(w, r, err)
		return
	}
	m, err := s.ent.Member.Get(ctx, u.ID)
	if ent.IsNotFound(err) {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	tiers, err := s.activeTiers(ctx, u.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{
		"user":        api.User{ID: u.ID, Email: u.Email, Name: u.Name, EmailVerified: u.EmailVerified, CreatedAt: api.Time(m.CreatedAt)},
		"tiers":       tiers,
		"reauthUntil": nil,
	})
}

// DeleteAccountData is DELETE /api/account/data. It deletes the member's data here, keyed by the Neon user id: progress, entitlements
// and the member row, plus the mail-quota rows for their address. Audit rows are kept but
// anonymised (user_id and user_agent cleared). With no data here it is a no-op (204), so a retry
// after success is harmless and sends no second email. It does not delete the Neon Auth user, and
// it doesn't create a member first (Handler leaves it out of withMember). The account-deleted email
// goes to the address read from neon_auth before deleting.
func (s *Server) DeleteAccountData(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	u, err := s.neonUser(ctx, p.UserID) // for the address: the quota rows and the email
	if err != nil {
		s.fail(w, r, err)
		return
	}
	deleted := false
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		if err := tx.AuditLog.Update().Where(auditlog.UserID(p.UserID)).ClearUserID().ClearUserAgent().Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Progress.Delete().Where(progress.UserID(p.UserID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Entitlement.Delete().Where(entitlement.UserID(p.UserID)).Exec(ctx); err != nil {
			return err
		}
		n, err := tx.Member.Delete().Where(member.ID(p.UserID)).Exec(ctx)
		if err != nil {
			return err
		}
		deleted = n > 0
		if u != nil {
			if _, err := tx.EmailSend.Delete().Where(emailsend.Key(mac(s.keyEmail, emailNorm(u.Email)))).Exec(ctx); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if deleted {
		s.audit(r, "", "account.deleted")
		if u != nil {
			s.send(ctx, mail.AccountDeleted(u.Email))
		}
	}
	api.NoContent(w)
}

// emailNorm is the lower-cased, trimmed address that keys the per-address mail quota.
func emailNorm(email string) string { return strings.ToLower(strings.TrimSpace(email)) }
