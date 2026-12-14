package server

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"entgo.io/ent/dialect/sql"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/auditlog"
	entcontent "github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/content"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailsend"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/emailtoken"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/invite"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/loginthrottle"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/session"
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

// Cleanup deletes expired sessions and tokens, stale throttle and quota rows, and audit rows past
// retention.
func (s *Server) Cleanup(ctx context.Context) error {
	now := s.now()
	steps := []func() (int, error){
		func() (int, error) {
			return s.ent.Session.Delete().
				Where(session.Or(session.ExpiresAtLTE(now), session.AbsoluteExpiresAtLTE(now))).
				Exec(ctx)
		},
		func() (int, error) {
			return s.ent.EmailToken.Delete().Where(emailtoken.ExpiresAtLTE(now.Add(-24 * time.Hour))).Exec(ctx)
		},
		func() (int, error) {
			return s.ent.LoginThrottle.Delete().
				Where(
					loginthrottle.LastFailedAtLTE(now.Add(-throttleDecay)),
					loginthrottle.Or(loginthrottle.LockedUntilIsNil(), loginthrottle.LockedUntilLTE(now)),
				).
				Exec(ctx)
		},
		func() (int, error) {
			return s.ent.EmailSend.Delete().Where(emailsend.SentAtLTE(now.Add(-time.Hour))).Exec(ctx)
		},
		func() (int, error) {
			return s.ent.AuditLog.Delete().Where(auditlog.CreatedAtLTE(now.Add(-auditRetention))).Exec(ctx)
		},
	}
	for _, step := range steps {
		if _, err := step(); err != nil {
			return err
		}
	}
	return nil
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
