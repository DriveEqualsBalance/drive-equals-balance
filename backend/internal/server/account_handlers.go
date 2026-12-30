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
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/cbtexplored"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/cbtround"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailsend"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/entitlement"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/member"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/passplan"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/progress"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/quizattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryquiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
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
		"user":        api.User{ID: u.ID, Email: u.Email, Name: u.Name, EmailVerified: u.EmailVerified, Alpha: u.Alpha, CreatedAt: api.Time(m.CreatedAt)},
		"tiers":       tiers,
		"reauthUntil": nil,
	})
}

// DeleteAccountData is DELETE /api/account/data: it deletes the member's account, here and in
// Neon, in this order:
//
//  1. Without the Neon admin client (NEON_API_KEY, NEON_PROJECT_ID) it answers 503 before
//     deleting anything; so does a preview whose Neon Auth URL resolves to the project's default
//     (production) branch (neonauth.ErrDefaultBranch). Any other branch-lookup failure is left
//     to step 5 (502, retry).
//  2. A verified token whose user isn't in neon_auth."user" means the Neon user is already
//     deleted (say Neon deleted it but its answer was lost, so we said 502): it re-runs the delete
//     of our rows and answers 204, with no recent-sign-in check (the sessions went with the user)
//     and no email (the address went too).
//  3. Recent sign-in: the member's newest neon_auth.session must be at most recentSignIn old,
//     else 409 {"reason":"reauth"}. (The JWT has no session id and its iat moves on refresh.)
//  4. Our data, in one transaction (deleteOurData). Idempotent.
//  5. The Neon user, through Neon's management API (it also removes their sessions). If that
//     fails the answer is 502 {"reason":"retry"} with our rows already gone: the retry repeats
//     every step and finishes the job.
//     A 404 counts as "already deleted" only if neon_auth."user" no longer has the row; if it
//     does, the answer is 502 {"reason":"retry"} too.
//  6. Only if this request's Neon delete removed the user (not a 404 because a concurrent request
//     got there first): the account.deleted audit and the AccountDeleted email to the address read
//     from neon_auth before step 5. Then 204.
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
	if err := s.admin.Ready(ctx); errors.Is(err, neonauth.ErrDefaultBranch) {
		log.Printf("delete account: unavailable: %v", err)
		api.Unavailable(w)
		return
	}
	u, err := s.neonUser(ctx, p.UserID) // for the address: the quota rows and the email
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if u == nil {
		s.alreadyDeleted(w, r, p.UserID)
		return
	}
	recent, err := s.signedInRecently(ctx, u.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if !recent {
		// A concurrent delete (a double-click) may have removed the user, and their sessions with
		// it, since we read it: that is "already deleted", not "sign in again".
		if again, err := s.neonUser(ctx, u.ID); err != nil {
			s.fail(w, r, err)
		} else if again == nil {
			s.alreadyDeleted(w, r, u.ID)
		} else {
			api.WriteError(w, http.StatusConflict, "reauth_required", map[string]any{"reason": "reauth"})
		}
		return
	}
	if err := s.deleteOurData(ctx, u.ID, u.Email); err != nil {
		s.fail(w, r, err)
		return
	}
	deleted, err := s.admin.DeleteUser(ctx, u.ID)
	if err != nil {
		log.Printf("delete account: our data is gone, Neon's delete failed: %v", err)
		api.WriteError(w, http.StatusBadGateway, "upstream_failed", map[string]any{"reason": "retry"})
		return
	}
	if !deleted {
		// Neon said 404. That is "already deleted" (a concurrent request got there first) only if
		// the user has really gone from this branch; if the row is still here, Neon was asked on
		// the wrong branch or answered wrongly, and the member must not be told it worked.
		again, err := s.neonUser(ctx, u.ID)
		if err != nil {
			s.fail(w, r, err)
			return
		}
		if again != nil {
			log.Printf("delete account: our data is gone, but Neon answered 404 for a user still in neon_auth.user")
			api.WriteError(w, http.StatusBadGateway, "upstream_failed", map[string]any{"reason": "retry"})
			return
		}
	}
	if deleted {
		s.audit(r, "", "account.deleted")
		s.send(ctx, mail.AccountDeleted(u.Email))
	}
	api.NoContent(w)
}

// alreadyDeleted answers a delete whose Neon user is gone: it re-runs the delete of our rows
// (idempotent) and answers 204, sending nothing.
func (s *Server) alreadyDeleted(w http.ResponseWriter, r *http.Request, userID string) {
	if err := s.deleteOurData(r.Context(), userID, ""); err != nil {
		s.fail(w, r, err)
		return
	}
	api.NoContent(w)
}

// deleteOurData deletes, in one transaction, the user's progress, saved Pass Plan, quiz and theory test attempts, entitlements and member row and,
// if email is known, the mail-quota rows for that address; audit rows are kept but anonymised
// (user_id and user_agent cleared). Deleting what is already gone changes nothing.
func (s *Server) deleteOurData(ctx context.Context, userID, email string) error {
	return s.withTx(ctx, func(tx *ent.Tx) error {
		if err := tx.AuditLog.Update().Where(auditlog.UserID(userID)).ClearUserID().ClearUserAgent().Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Progress.Delete().Where(progress.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.PassPlan.Delete().Where(passplan.ID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.QuizAttempt.Delete().Where(quizattempt.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.TheoryAttempt.Delete().Where(theoryattempt.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.TheoryQuiz.Delete().Where(theoryquiz.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.CbtRound.Delete().Where(cbtround.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.CbtExplored.Delete().Where(cbtexplored.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Entitlement.Delete().Where(entitlement.UserID(userID)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Member.Delete().Where(member.ID(userID)).Exec(ctx); err != nil {
			return err
		}
		if email == "" {
			return nil
		}
		_, err := tx.EmailSend.Delete().Where(emailsend.Key(mac(s.keyEmail, emailNorm(email)))).Exec(ctx)
		return err
	})
}

// signedInRecently reports whether the user's newest Neon Auth session was created at most
// recentSignIn ago (plain SQL: Neon owns neon_auth; Go only reads it).
func (s *Server) signedInRecently(ctx context.Context, userID string) (bool, error) {
	rows, err := s.ent.QueryContext(ctx, `SELECT max("createdAt") FROM neon_auth.session WHERE "userId"::text = $1`, userID)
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
