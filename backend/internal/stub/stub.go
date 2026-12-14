// Package stub serves every contract endpoint from fixtures, with no database, so the frontend
// can be built before the real server is ready. It runs the same route table and middleware as
// the real server (Origin check, 401 for unknown routes and so on).
//
// Error cases: send the header X-Stub-Scenario: <error code> on any request (see Scenarios).
// Any value of the stub's cookie counts as signed in. (The password routes are gone; Task 6 moves
// the stub to fake Neon tokens.)
package stub

import (
	"net/http"
	"sync"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

// ScenarioHeader picks an error response.
const ScenarioHeader = "X-Stub-Scenario"

// Scenarios lists the error codes X-Stub-Scenario accepts.
var Scenarios = map[string]func(http.ResponseWriter){
	"invalid_request":        api.InvalidRequest,
	"invalid_token":          api.InvalidToken,
	"unauthenticated":        api.Unauthenticated,
	"forbidden":              func(w http.ResponseWriter) { api.Forbidden(w, "premium") },
	"bad_origin":             api.BadOrigin,
	"not_found":              api.NotFound,
	"unsupported_media_type": api.UnsupportedMediaType,
	"rate_limited":           func(w http.ResponseWriter) { api.RateLimited(w, 30*time.Second) },
	"unavailable":            api.Unavailable,
}

// Server is the stub. Its state (name, progress) is in memory and shared by every caller.
type Server struct {
	cookie string // any value of this cookie means signed in
	now    func() time.Time

	mu       sync.Mutex
	email    string
	name     *string
	progress map[string]time.Time // slug -> completed at
}

// New returns a stub server.
func New(cookieName string) *Server {
	name := "Sam Rider"
	return &Server{
		cookie:   cookieName,
		now:      time.Now,
		email:    "rider@example.com",
		name:     &name,
		progress: map[string]time.Time{},
	}
}

// Handler returns the full /api handler.
func (s *Server) Handler(publicOrigin string) http.Handler {
	return api.NewRouter(api.Routes(s), api.Options{
		PublicOrigin: publicOrigin,
		Resolver:     s,
		Now:          s.now,
	})
}

// Resolve implements api.SessionResolver: any value of the stub's cookie means signed in, just now.
func (s *Server) Resolve(_ http.ResponseWriter, r *http.Request) *api.Principal {
	if ck, err := r.Cookie(s.cookie); err != nil || ck.Value == "" {
		return nil
	}
	return &api.Principal{UserID: "usr_stub", SessionID: "ses_stub", SignedInAt: s.now()}
}

// scenario writes the requested error, if any, and reports whether it did.
func scenario(w http.ResponseWriter, r *http.Request) bool {
	if f, ok := Scenarios[r.Header.Get(ScenarioHeader)]; ok {
		f(w)
		return true
	}
	return false
}

func (s *Server) user() api.User {
	s.mu.Lock()
	defer s.mu.Unlock()
	return api.User{ID: "usr_stub", Email: s.email, Name: s.name, EmailVerified: true, CreatedAt: "2026-12-01T09:00:00Z"}
}

// ScheduledCleanup has nothing to clean in the stub. (The stub sets no CRON_SECRET, so the
// router never lets a request reach it.)
func (s *Server) ScheduledCleanup(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	api.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) Me(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	if _, err := api.CurrentUser(r.Context()); err != nil {
		api.WriteJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{
		"user": s.user(), "tiers": []string{"member"}, "reauthUntil": api.Time(s.now().Add(10 * time.Minute)),
	})
}

func (s *Server) UpdateAccount(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		Name *string `json:"name"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Name != nil && len([]rune(*in.Name)) > 80 {
		api.InvalidRequest(w)
		return
	}
	s.mu.Lock()
	s.name = in.Name
	s.mu.Unlock()
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": s.user()})
}

func (s *Server) RevokeAllSessions(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	api.NoContent(w)
}

func (s *Server) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	api.NoContent(w)
}

func (s *Server) summary(it content.Item) api.ContentSummary {
	s.mu.Lock()
	_, done := s.progress[it.Slug]
	s.mu.Unlock()
	return api.ContentSummary{
		Slug: it.Slug, Title: it.Title, Summary: it.Summary, Kind: it.Kind, RequiredTier: it.RequiredTier,
		Locked: !content.CanAccess("member", it.RequiredTier), Completed: done,
	}
}

func (s *Server) ListContent(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	items := []api.ContentSummary{}
	for _, it := range content.Seed {
		items = append(items, s.summary(it))
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

func find(slug string) (content.Item, bool) {
	for _, it := range content.Seed {
		if it.Slug == slug {
			return it, true
		}
	}
	return content.Item{}, false
}

func (s *Server) GetContent(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	it, ok := find(r.PathValue("slug"))
	if !ok {
		api.NotFound(w)
		return
	}
	if !content.CanAccess("member", it.RequiredTier) {
		api.Forbidden(w, it.RequiredTier)
		return
	}
	d := api.ContentDetail{ContentSummary: s.summary(it)}
	if it.Kind == "article" {
		html, err := content.RenderMarkdown(it.BodyMarkdown)
		if err != nil {
			api.InternalError(w)
			return
		}
		d.BodyHTML = &html
	} else {
		d.Media = &api.Media{Type: it.Kind, Available: false}
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{"item": d})
}

func (s *Server) PutProgress(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	it, ok := find(r.PathValue("slug"))
	if !ok {
		api.NotFound(w)
		return
	}
	if !content.CanAccess("member", it.RequiredTier) {
		api.Forbidden(w, it.RequiredTier)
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
	s.mu.Lock()
	if *in.Completed {
		s.progress[it.Slug] = now
	} else {
		delete(s.progress, it.Slug)
	}
	s.mu.Unlock()
	api.WriteJSON(w, http.StatusOK, api.Progress{Slug: it.Slug, Completed: *in.Completed, UpdatedAt: api.Time(now)})
}
