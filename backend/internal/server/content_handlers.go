package server

import (
	"database/sql"
	"errors"
	"net/http"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

type contentRow struct {
	ID, Slug, Title, Summary, Kind, RequiredTier string
	BodyHTML                                     sql.NullString
	Completed                                    bool
}

func (c contentRow) summary(userTier string) api.ContentSummary {
	return api.ContentSummary{
		Slug: c.Slug, Title: c.Title, Summary: c.Summary, Kind: c.Kind, RequiredTier: c.RequiredTier,
		Locked: !content.CanAccess(userTier, c.RequiredTier), Completed: c.Completed,
	}
}

// userTier returns the user's best active tier ("" if none).
func (s *Server) userTier(r *http.Request, userID string) (string, error) {
	tiers, err := s.activeTiers(r.Context(), userID)
	return content.BestTier(tiers), err
}

// ListContent returns published items with locked/completed flags. Locked items show only their
// title and summary; bodies and media never appear in the list.
func (s *Server) ListContent(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	tier, err := s.userTier(r, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	now := ms(s.now())
	rows, err := s.db.QueryContext(r.Context(), `SELECT c.id, c.slug, c.title, c.summary, c.kind, c.required_tier, COALESCE(pr.completed, 0)
		FROM content c LEFT JOIN progress pr ON pr.content_id = c.id AND pr.user_id = ?
		WHERE c.published_at IS NOT NULL AND c.published_at <= ? ORDER BY c.sort_order, c.slug`, p.UserID, now)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	defer rows.Close()
	items := []api.ContentSummary{}
	for rows.Next() {
		var c contentRow
		if err := rows.Scan(&c.ID, &c.Slug, &c.Title, &c.Summary, &c.Kind, &c.RequiredTier, &c.Completed); err != nil {
			s.fail(w, r, err)
			return
		}
		items = append(items, c.summary(tier))
	}
	if err := rows.Err(); err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

// loadAccessible loads a published item by slug and checks the tier: 404 if missing or a draft,
// 403 forbidden if the tier is too low.
func (s *Server) loadAccessible(w http.ResponseWriter, r *http.Request) (*api.Principal, *contentRow, string, bool) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return nil, nil, "", false
	}
	var c contentRow
	err := s.db.QueryRowContext(r.Context(), `SELECT c.id, c.slug, c.title, c.summary, c.kind, c.required_tier, c.body_html, COALESCE(pr.completed, 0)
		FROM content c LEFT JOIN progress pr ON pr.content_id = c.id AND pr.user_id = ?
		WHERE c.slug = ? AND c.published_at IS NOT NULL AND c.published_at <= ?`, p.UserID, r.PathValue("slug"), ms(s.now())).
		Scan(&c.ID, &c.Slug, &c.Title, &c.Summary, &c.Kind, &c.RequiredTier, &c.BodyHTML, &c.Completed)
	if errors.Is(err, sql.ErrNoRows) {
		api.NotFound(w)
		return nil, nil, "", false
	}
	if err != nil {
		s.fail(w, r, err)
		return nil, nil, "", false
	}
	tier, err := s.userTier(r, p.UserID)
	if err != nil {
		s.fail(w, r, err)
		return nil, nil, "", false
	}
	if !content.CanAccess(tier, c.RequiredTier) {
		s.audit(r, p.UserID, "authz.denied")
		api.Forbidden(w, c.RequiredTier)
		return nil, nil, "", false
	}
	return p, &c, tier, true
}

func (s *Server) GetContent(w http.ResponseWriter, r *http.Request) {
	_, c, tier, ok := s.loadAccessible(w, r)
	if !ok {
		return
	}
	d := api.ContentDetail{ContentSummary: c.summary(tier)}
	if c.Kind == "article" {
		html := c.BodyHTML.String
		d.BodyHTML = &html
	} else {
		d.Media = &api.Media{Type: c.Kind, Available: false} // Stream and R2 are deferred
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"item": d})
}

func (s *Server) PutProgress(w http.ResponseWriter, r *http.Request) {
	p, c, _, ok := s.loadAccessible(w, r)
	if !ok {
		return
	}
	var in struct {
		Completed *bool `json:"completed"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Completed == nil {
		api.InvalidRequest(w)
		return
	}
	now := s.now()
	if _, err := s.db.ExecContext(r.Context(), `INSERT INTO progress (user_id, content_id, completed, updated_at) VALUES (?, ?, ?, ?)
		ON CONFLICT(user_id, content_id) DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at`,
		p.UserID, c.ID, *in.Completed, ms(now)); err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, api.Progress{Slug: c.Slug, Completed: *in.Completed, UpdatedAt: api.Time(now)})
}
