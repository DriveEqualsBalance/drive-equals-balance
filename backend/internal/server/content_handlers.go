package server

import (
	"net/http"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	entcontent "github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/content"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/progress"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

type contentRow struct {
	ID, Slug, Title, Summary, Kind, RequiredTier string
	BodyHTML                                     *string
	Completed                                    bool
}

// toContentRow converts an item loaded with (at most) the current user's progress row.
func toContentRow(c *ent.Content) contentRow {
	row := contentRow{ID: c.ID, Slug: c.Slug, Title: c.Title, Summary: c.Summary, Kind: string(c.Kind), RequiredTier: c.RequiredTier, BodyHTML: c.BodyHTML}
	for _, p := range c.Edges.Progress {
		row.Completed = p.Completed // no progress row means not completed
	}
	return row
}

// publishedContent queries published items (published_at set and not in the future, so drafts
// stay hidden) with the user's progress row attached (the old LEFT JOIN).
func (s *Server) publishedContent(userID string) *ent.ContentQuery {
	now := s.now()
	return s.ent.Content.Query().
		Where(entcontent.PublishedAtNotNil(), entcontent.PublishedAtLTE(now)).
		WithProgress(func(q *ent.ProgressQuery) { q.Where(progress.UserID(userID)) })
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
	all, err := s.publishedContent(p.UserID).
		Order(ent.Asc(entcontent.FieldSortOrder), ent.Asc(entcontent.FieldSlug)).
		All(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	items := []api.ContentSummary{}
	for _, c := range all {
		items = append(items, toContentRow(c).summary(tier))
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
	item, err := s.publishedContent(p.UserID).Where(entcontent.Slug(r.PathValue("slug"))).Only(r.Context())
	if ent.IsNotFound(err) {
		api.NotFound(w)
		return nil, nil, "", false
	}
	if err != nil {
		s.fail(w, r, err)
		return nil, nil, "", false
	}
	c := toContentRow(item)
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
		html := ""
		if c.BodyHTML != nil {
			html = *c.BodyHTML
		}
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
	err := s.ent.Progress.Create().
		SetUserID(p.UserID).
		SetContentID(c.ID).
		SetCompleted(*in.Completed).
		SetUpdatedAt(now).
		OnConflictColumns(progress.FieldUserID, progress.FieldContentID).
		Update(func(u *ent.ProgressUpsert) {
			u.UpdateCompleted()
			u.UpdateUpdatedAt()
		}).
		Exec(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, api.Progress{Slug: c.Slug, Completed: *in.Completed, UpdatedAt: api.Time(now)})
}
