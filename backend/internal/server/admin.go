package server

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

// Seed upserts the catalogue in content.Seed (Markdown rendered and sanitised here, at seed time).
// Existing rows keep their id and first publish date.
func (s *Server) Seed(ctx context.Context) error {
	now := ms(s.now())
	for _, it := range content.Seed {
		var html any
		if it.BodyMarkdown != "" {
			h, err := content.RenderMarkdown(it.BodyMarkdown)
			if err != nil {
				return fmt.Errorf("render %s: %w", it.Slug, err)
			}
			html = h
		}
		if _, err := s.db.ExecContext(ctx, `INSERT INTO content (id, slug, title, summary, kind, required_tier, body_md, body_html, published_at, sort_order)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(slug) DO UPDATE SET title = excluded.title, summary = excluded.summary, kind = excluded.kind,
				required_tier = excluded.required_tier, body_md = excluded.body_md, body_html = excluded.body_html,
				published_at = COALESCE(content.published_at, excluded.published_at), sort_order = excluded.sort_order`,
			newID("cnt"), it.Slug, it.Title, it.Summary, it.Kind, it.RequiredTier, it.BodyMarkdown, html, now, it.SortOrder); err != nil {
			return fmt.Errorf("seed %s: %w", it.Slug, err)
		}
	}
	return nil
}

// SeedIfEmpty seeds when the content table is empty (development convenience).
func (s *Server) SeedIfEmpty(ctx context.Context) error {
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM content`).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	return s.Seed(ctx)
}

// Invite adds an address to the invite list.
func (s *Server) Invite(ctx context.Context, email string) error {
	_, norm, ok := normEmail(email)
	if !ok {
		return fmt.Errorf("not a valid email address: %q", email)
	}
	_, err := s.db.ExecContext(ctx, `INSERT INTO invites (email_norm, created_at) VALUES (?, ?) ON CONFLICT DO NOTHING`, norm, ms(s.now()))
	return err
}

// Cleanup deletes expired sessions and tokens, stale throttle and quota rows, and audit rows past
// retention.
func (s *Server) Cleanup(ctx context.Context) error {
	now := s.now()
	stmts := []struct {
		q    string
		args []any
	}{
		{`DELETE FROM sessions WHERE expires_at <= ? OR absolute_expires_at <= ?`, []any{ms(now), ms(now)}},
		{`DELETE FROM email_tokens WHERE expires_at <= ?`, []any{ms(now.Add(-24 * time.Hour))}},
		{`DELETE FROM login_throttle WHERE last_failed_at <= ? AND (locked_until IS NULL OR locked_until <= ?)`, []any{ms(now.Add(-accountDecay)), ms(now)}},
		{`DELETE FROM email_sends WHERE sent_at <= ?`, []any{ms(now.Add(-time.Hour))}},
		{`DELETE FROM audit_log WHERE created_at <= ?`, []any{ms(now.Add(-auditRetention))}},
	}
	for _, st := range stmts {
		if _, err := s.db.ExecContext(ctx, st.q, st.args...); err != nil {
			return err
		}
	}
	return nil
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
