package server

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"entgo.io/ent/dialect/sql"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/auditlog"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/cbtexplored"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/cbtround"
	entcontent "github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/content"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailsend"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/entitlement"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/invite"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/member"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/passplan"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/progress"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/quizattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryquiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/webhookevent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

// Seed upserts the catalogue in content.Seed (Markdown rendered and sanitised here, at seed time).
// Existing rows keep their id and first publish date.
func (s *Server) Seed(ctx context.Context) error {
	now := s.now()
	for _, it := range content.Seed {
		var html *string
		if it.BodyMarkdown != "" {
			h, err := content.RenderMarkdown(it.BodyMarkdown)
			if err != nil {
				return fmt.Errorf("render %s: %w", it.Slug, err)
			}
			html = &h
		}
		err := s.ent.Content.Create().
			SetID(newID("cnt")).
			SetSlug(it.Slug).
			SetTitle(it.Title).
			SetSummary(it.Summary).
			SetKind(entcontent.Kind(it.Kind)).
			SetRequiredTier(it.RequiredTier).
			SetBodyMd(it.BodyMarkdown).
			SetNillableBodyHTML(html).
			SetPublishedAt(now).
			SetSortOrder(it.SortOrder).
			OnConflict(
				sql.ConflictColumns(entcontent.FieldSlug),
				sql.ResolveWith(func(u *sql.UpdateSet) {
					for _, f := range []string{entcontent.FieldTitle, entcontent.FieldSummary, entcontent.FieldKind,
						entcontent.FieldRequiredTier, entcontent.FieldBodyMd, entcontent.FieldBodyHTML, entcontent.FieldSortOrder} {
						u.SetExcluded(f)
					}
					// Keep the first publish date.
					u.Set(entcontent.FieldPublishedAt, sql.Expr(`COALESCE("content"."published_at", "excluded"."published_at")`))
				}),
			).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("seed %s: %w", it.Slug, err)
		}
	}
	return nil
}

// SeedIfEmpty seeds when the content table is empty (development convenience).
func (s *Server) SeedIfEmpty(ctx context.Context) error {
	has, err := s.ent.Content.Query().Exist(ctx)
	if err != nil || has {
		return err
	}
	return s.Seed(ctx)
}

// Invite adds an address to the invite list.
func (s *Server) Invite(ctx context.Context, email string) error {
	_, norm, ok := normEmail(email)
	if !ok {
		return fmt.Errorf("not a valid email address: %q", email)
	}
	// ON CONFLICT DO UPDATE with no change (Ignore), not DO NOTHING: ent reads back the row, and DO
	// NOTHING returns none for an address already on the list.
	return s.ent.Invite.Create().SetID(norm).SetCreatedAt(s.now()).OnConflictColumns(invite.FieldID).Ignore().Exec(ctx)
}

// Cleanup deletes stale mail-quota rows, audit rows past retention, seen webhook event ids past
// their replay window, and orphaned members' data (deleteOrphans).
func (s *Server) Cleanup(ctx context.Context) error {
	now := s.now()
	steps := []func() (int, error){
		func() (int, error) { return s.deleteOrphans(ctx, now) },
		func() (int, error) {
			return s.ent.EmailSend.Delete().Where(emailsend.SentAtLTE(now.Add(-time.Hour))).Exec(ctx)
		},
		func() (int, error) {
			return s.ent.AuditLog.Delete().Where(auditlog.CreatedAtLTE(now.Add(-auditRetention))).Exec(ctx)
		},
		func() (int, error) {
			return s.ent.WebhookEvent.Delete().Where(webhookevent.ReceivedAtLTE(now.Add(-webhookRetention))).Exec(ctx)
		},
	}
	for _, step := range steps {
		if _, err := step(); err != nil {
			return err
		}
	}
	return nil
}

// orphanGrace is how old a member row must be before Cleanup may treat it as an orphan, so a
// brand-new sign-up is never raced.
const orphanGrace = time.Hour

// The orphan step's safety valve: it deletes nothing when more members than this share (or this
// minimum, whichever is larger) would go at once, or when neon_auth."user" is empty. Either
// suggests a wrong or broken neon_auth (another branch's database, a failed restore), not
// members who left.
const (
	orphanMaxShare = 0.20
	orphanMinCap   = 5
)

// deleteOrphans deletes the data of members whose Neon Auth user no longer exists (deleted in
// Neon without DELETE /api/account/data finishing, say), as DeleteAccountData would: progress, the saved Pass Plan,
// entitlements and the member row go; audit rows stay, anonymised. Only members created more than
// orphanGrace ago count. It runs in one transaction: the orphans are read once (and their member
// rows locked) so every table sees the same set. Past the safety valve (orphanMaxShare,
// orphanMinCap, or no Neon users at all) it deletes nothing and logs a warning instead. It
// returns how many members it removed.
func (s *Server) deleteOrphans(ctx context.Context, now time.Time) (int, error) {
	var removed int
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		// (Hand-written SQL: neon_auth is not in the ent schema.)
		rows, err := tx.QueryContext(ctx, `SELECT m.id FROM "member" m
			WHERE m.created_at <= $1 AND NOT EXISTS (SELECT 1 FROM neon_auth."user" u WHERE u.id::text = m.id)
			FOR UPDATE OF m SKIP LOCKED`, now.Add(-orphanGrace))
		if err != nil {
			return err
		}
		var ids []string
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err != nil {
				rows.Close()
				return err
			}
			ids = append(ids, id)
		}
		rows.Close()
		if err := rows.Err(); err != nil || len(ids) == 0 {
			return err
		}
		var neonUsers, members int
		crows, err := tx.QueryContext(ctx, `SELECT (SELECT COUNT(*) FROM neon_auth."user"), (SELECT COUNT(*) FROM "member")`)
		if err != nil {
			return err
		}
		if crows.Next() {
			err = crows.Scan(&neonUsers, &members)
		}
		crows.Close()
		if err != nil {
			return err
		}
		if err := crows.Err(); err != nil {
			return err
		}
		limit := max(orphanMinCap, int(float64(members)*orphanMaxShare))
		if neonUsers == 0 || len(ids) > limit {
			log.Printf("cleanup: warning: %d of %d members look orphaned and neon_auth has %d users; "+
				"deleting none (limit %d, and neon_auth must not be empty). Check NEON_AUTH_BASE_URL and DATABASE_URL point at the same branch.",
				len(ids), members, neonUsers, limit)
			return nil
		}
		if err := tx.AuditLog.Update().Where(auditlog.UserIDIn(ids...)).ClearUserID().ClearUserAgent().Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Progress.Delete().Where(progress.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.PassPlan.Delete().Where(passplan.IDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.QuizAttempt.Delete().Where(quizattempt.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.TheoryAttempt.Delete().Where(theoryattempt.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.TheoryQuiz.Delete().Where(theoryquiz.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.CbtRound.Delete().Where(cbtround.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.CbtExplored.Delete().Where(cbtexplored.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		if _, err := tx.Entitlement.Delete().Where(entitlement.UserIDIn(ids...)).Exec(ctx); err != nil {
			return err
		}
		removed, err = tx.Member.Delete().Where(member.IDIn(ids...)).Exec(ctx)
		return err
	})
	if err == nil && removed > 0 {
		log.Printf("cleanup: removed %d orphaned members' data", removed)
	}
	return removed, err
}

// ScheduledCleanup is GET /api/internal/cleanup (Access Cron): Vercel's scheduler calls it hourly,
// because on Vercel the server may be paused between requests and RunCleanup's ticker can't be
// relied on.
func (s *Server) ScheduledCleanup(w http.ResponseWriter, r *http.Request) {
	if err := s.Cleanup(r.Context()); err != nil {
		log.Printf("scheduled cleanup: %v", err)
		api.InternalError(w)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// RunCleanup runs Cleanup every interval until ctx is done.
func (s *Server) RunCleanup(ctx context.Context, interval time.Duration) {
	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		if err := s.Cleanup(ctx); err != nil && ctx.Err() == nil {
			log.Printf("cleanup: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}
