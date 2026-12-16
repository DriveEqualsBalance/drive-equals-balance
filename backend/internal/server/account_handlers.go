package server

import (
	"context"
	"database/sql"
	"errors"
	"log"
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

// DeleteAccountData is DELETE /api/account/data: it deletes the member's account, here and in
// Neon, in this order:
//
//  1. Without the Neon admin client (NEON_API_KEY, NEON_PROJECT_ID) it answers 503 before
//     deleting anything. A user not in neon_auth."user" (already deleted) is no identity: 401.
//  2. Recent sign-in: the member's newest neon_auth.session must be at most recentSignIn old,
//     else 409 {"reason":"reauth"}. (The JWT has no session id and its iat moves on refresh.)
//  3. Our data, in one transaction: progress, entitlements, the member row and the mail-quota
//     rows for their address; audit rows are kept but anonymised. Idempotent.
//  4. The Neon user, through Neon's management API (it also removes their sessions). If that
//     fails the answer is 502 {"reason":"retry"} with our rows already gone: the retry repeats
//     every step and finishes the job.
//  5. Then, once, the account.deleted audit and the AccountDeleted email to the address read from
//     neon_auth before step 4, and 204. After success the Neon user and its sessions are gone, so
//     a repeat is a 401 that sends nothing.
//
// It doesn't create a member first (Handler leaves it out of withMember).
func (s *Server) DeleteAccountData(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	if s.admin == nil {
		api.Unavailable(w)
		return
	}
	ctx := r.Context()
	u, err := s.neonUser(ctx, p.UserID) // for the address: the quota rows and the email
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u == nil {
		api.Unauthenticated(w)
		return
	}
	recent, err := s.signedInRecently(ctx, u.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if !recent {
		api.WriteError(w, http.StatusConflict, "reauth_required", map[string]any{"reason": "reauth"})
		return
	}
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		if err := tx.AuditLog.Update().Where(auditlog.UserID(u.ID)).ClearUserID().ClearUserAgent().Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Progress.Delete().Where(progress.UserID(u.ID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Entitlement.Delete().Where(entitlement.UserID(u.ID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Member.Delete().Where(member.ID(u.ID)).Exec(ctx); err != nil {
			return err
		}
		_, err := tx.EmailSend.Delete().Where(emailsend.Key(mac(s.keyEmail, emailNorm(u.Email)))).Exec(ctx)
		return err
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if err := s.admin.DeleteUser(ctx, u.ID); err != nil {
		log.Printf("delete account: our data is gone, Neon's delete failed: %v", err)
		api.WriteError(w, http.StatusBadGateway, "upstream_failed", map[string]any{"reason": "retry"})
		return
	}
	s.audit(r, "", "account.deleted")
	s.send(ctx, mail.AccountDeleted(u.Email))
	api.NoContent(w)
}

// signedInRecently reports whether the user's newest Neon Auth session was created at most
// recentSignIn ago (plain SQL: Neon owns neon_auth; Go only reads it).
func (s *Server) signedInRecently(ctx context.Context, userID string) (bool, error) {
	rows, err := s.ent.QueryContext(ctx, `SELECT max("createdAt") FROM neon_auth.session WHERE "userId" = $1`, userID)
	if err != nil {
		return false, err
	}
	defer rows.Close()
	var newest sql.NullTime
	if rows.Next() {
		if err := rows.Scan(&newest); err != nil {
			return false, err
		}
	}
	if err := rows.Err(); err != nil {
		return false, err
	}
	return newest.Valid && !newest.Time.Before(s.now().Add(-recentSignIn)), nil
}

// emailNorm is the lower-cased, trimmed address that keys the per-address mail quota.
func emailNorm(email string) string { return strings.ToLower(strings.TrimSpace(email)) }
