package server

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"unicode"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/entitlement"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/member"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

// neonUser is a row of Neon Auth's user table, which Neon owns: Go only reads it.
type neonUser struct {
	ID, Email     string
	Name          *string
	EmailVerified bool
	// Alpha: the Neon Auth role includes alpha (testers, added in the Neon console). A display
	// label for the site (Alpha courses): nothing here allows or refuses an action by it.
	Alpha bool
}

// hasRole reports whether a Better Auth role value (several roles are comma-separated) includes
// want, ignoring spaces and case.
func hasRole(roles, want string) bool {
	for _, r := range strings.Split(roles, ",") {
		if strings.EqualFold(strings.TrimSpace(r), want) {
			return true
		}
	}
	return false
}

// neonUser loads a Neon Auth user by id; nil if there is none (never signed up, or deleted). It,
// neonUserExistsByEmail and Cleanup's orphan query are the only reads of the neon_auth schema;
// nothing writes to it. (Hand-written SQL: the table is not ours, so it is not in the ent schema.)
// Neon's ids are uuid but ours are text, so every comparison is on id::text: a sub that is not a
// uuid then matches nothing (no such user) instead of failing the query.
func (s *Server) neonUser(ctx context.Context, id string) (*neonUser, error) {
	rows, err := s.ent.QueryContext(ctx, `SELECT id::text, email, name, "emailVerified", role FROM neon_auth."user" WHERE id::text = $1`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	if !rows.Next() {
		return nil, rows.Err()
	}
	var u neonUser
	var name, role sql.NullString
	if err := rows.Scan(&u.ID, &u.Email, &name, &u.EmailVerified, &role); err != nil {
		return nil, err
	}
	u.Alpha = role.Valid && hasRole(role.String, "alpha")
	if name.Valid && name.String != "" {
		u.Name = &name.String
	}
	return &u, nil
}

// neonUserExistsByEmail reports whether a Neon Auth user has the address norm (already
// lower-cased), comparing case-insensitively.
func (s *Server) neonUserExistsByEmail(ctx context.Context, norm string) (bool, error) {
	rows, err := s.ent.QueryContext(ctx, `SELECT EXISTS (SELECT 1 FROM neon_auth."user" WHERE lower(email) = $1)`, norm)
	if err != nil {
		return false, err
	}
	defer rows.Close()
	var ok bool
	if rows.Next() {
		if err := rows.Scan(&ok); err != nil {
			return false, err
		}
	}
	return ok, rows.Err()
}

// errNoNeonUser is ensureMember's answer for a user id that isn't in neon_auth."user": a token
// still valid after the Neon user was deleted, or one for a user who never existed there.
var errNoNeonUser = errors.New("no such Neon Auth user")

// ensureMember makes sure the Neon user userID has a member row here. The first call for an id
// checks the user exists in neon_auth."user" (errNoNeonUser if not, so a deleted user's
// still-valid token can't bring their data back), then inserts the row (INSERT … ON CONFLICT DO
// NOTHING, so concurrent first requests race safely on the primary key) and, in the same
// transaction, grants the free member entitlement (source=signup) and audits signed_up; only the
// call whose insert took effect does that. Later calls find the row with one read and change
// nothing.
func (s *Server) ensureMember(ctx context.Context, userID string) error {
	if userID == "" {
		return errors.New("ensureMember: empty user id")
	}
	if ok, err := s.ent.Member.Query().Where(member.ID(userID)).Exist(ctx); err != nil || ok {
		return err
	}
	switch u, err := s.neonUser(ctx, userID); {
	case err != nil:
		return err
	case u == nil:
		return errNoNeonUser
	}
	ctx = context.WithoutCancel(ctx) // a client hanging up mustn't half-create a member
	return s.withTx(ctx, func(tx *ent.Tx) error {
		now := s.now()
		// (Hand-written SQL: ent's DO NOTHING can't report whether this call inserted the row.)
		res, err := tx.ExecContext(ctx, `INSERT INTO "member" ("id", "created_at") VALUES ($1, $2) ON CONFLICT ("id") DO NOTHING`, userID, now)
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil || n == 0 {
			return err // another request created the member first
		}
		if err := tx.Entitlement.Create().SetID(newID("ent")).SetUserID(userID).SetTier("member").SetSource("signup").
			SetStartsAt(now).SetCreatedAt(now).Exec(ctx); err != nil {
			return err
		}
		return tx.AuditLog.Create().SetID(newID("aud")).SetUserID(userID).SetEvent("signed_up").SetCreatedAt(now).Exec(ctx)
	})
}

// withMember runs ensureMember for the signed-in user before next. Handler wraps every Session
// route except DELETE /api/account/data in it. A user who isn't in neon_auth."user" gets the same 401
// as no identity.
func (s *Server) withMember(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		p, ok := api.MustUser(w, r)
		if !ok {
			return
		}
		if err := s.ensureMember(r.Context(), p.UserID); errors.Is(err, errNoNeonUser) {
			api.Unauthenticated(w)
			return
		} else if err != nil {
			s.fail(w, r, err)
			return
		}
		next(w, r)
	}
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
