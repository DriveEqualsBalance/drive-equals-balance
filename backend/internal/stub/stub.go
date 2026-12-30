// Package stub serves every contract endpoint from fixtures, with no database, so the frontend
// can be built before the real server is ready. It runs the same route table and middleware as
// the real server (Origin check, 401 for unknown routes and so on).
//
// Error cases: send the header X-Stub-Scenario: <error code> on any request (see Scenarios).
// Identity: send "Authorization: Bearer stub:u_demo" to be the demo member; any other token, or
// none, is no identity (the real API reads only a Neon JWT from that header, and never a cookie).
// The stub verifies no signatures, so it must never run in production (see Guard).
package stub

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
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

// DemoToken is the bearer token that signs in as the demo member.
const DemoToken = "stub:" + demoID

const demoID = "u_demo"

// Guard refuses to run the stub in production: it accepts a made-up token as identity.
func Guard(getenv func(string) string) error {
	if getenv("VERCEL_ENV") == "production" || getenv("APP_ENV") == "production" {
		return errors.New("stub mode fakes authentication and must not run in production")
	}
	return nil
}

// Server is the stub. Its state (name, progress) is in memory and shared by every caller.
type Server struct {
	now func() time.Time

	mu       sync.Mutex
	email    string
	name     *string
	progress map[string]time.Time // slug -> completed at
	passPlan json.RawMessage      // nil until saved
	planAt   time.Time

	attempts   map[string]*stubAttempt // quiz attempts by id
	attemptSeq int

	theoryCurrent *stubTheory      // the unfinished theory test, if any
	theoryLast    *stubTheory      // the last finished one, if any
	theoryDone    []*stubTheory    // every finished one, newest first
	topicQuizzes  []*stubTopicQuiz // topic quizzes, newest first
	cbt           stubCbt
}

// New returns a stub server.
func New() *Server {
	s := &Server{now: time.Now}
	s.reset()
	return s
}

// reset puts the demo member back to a fresh state.
func (s *Server) reset() {
	name := "Sam Rider"
	s.mu.Lock()
	defer s.mu.Unlock()
	s.email = "rider@example.com"
	s.name = &name
	s.progress = map[string]time.Time{}
	s.passPlan = nil
	s.planAt = time.Time{}
	s.attempts = map[string]*stubAttempt{}
	s.theoryCurrent, s.theoryLast, s.theoryDone, s.topicQuizzes = nil, nil, nil, nil
	s.cbt = stubCbt{}
}

// Handler returns the full /api handler.
func (s *Server) Handler(publicOrigin string) http.Handler {
	return api.NewRouter(api.Routes(s), api.Options{
		PublicOrigin: publicOrigin,
		Resolver:     s,
		Now:          s.now,
	})
}

// Resolve implements api.SessionResolver: "Authorization: Bearer stub:u_demo" is the demo member;
// anything else is no identity.
func (s *Server) Resolve(_ http.ResponseWriter, r *http.Request) *api.Principal {
	scheme, token, ok := strings.Cut(r.Header.Get("Authorization"), " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || token != DemoToken {
		return nil
	}
	return &api.Principal{UserID: demoID, SignedInAt: s.now()}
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
	return api.User{ID: demoID, Email: s.email, Name: s.name, EmailVerified: true, CreatedAt: "2026-12-01T09:00:00Z"}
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
		"user": s.user(), "tiers": []string{"member"}, "reauthUntil": nil,
	})
}

// NeonWebhook refuses every delivery: the stub has no Neon branch to verify signatures against.
func (s *Server) NeonWebhook(w http.ResponseWriter, r *http.Request) {
	api.WriteError(w, http.StatusUnauthorized, "invalid_signature", nil)
}

// DeleteScenarios are the X-Stub-Scenario values only DELETE /api/account/data accepts, with the
// real server's bodies: reauth (409, sign in again) and retry (502, Neon's delete failed).
var DeleteScenarios = map[string]func(http.ResponseWriter){
	"reauth": func(w http.ResponseWriter) {
		api.WriteError(w, http.StatusConflict, "reauth_required", map[string]any{"reason": "reauth"})
	},
	"retry": func(w http.ResponseWriter) {
		api.WriteError(w, http.StatusBadGateway, "upstream_failed", map[string]any{"reason": "retry"})
	},
}

func (s *Server) DeleteAccountData(w http.ResponseWriter, r *http.Request) {
	if f, ok := DeleteScenarios[r.Header.Get(ScenarioHeader)]; ok {
		f(w)
		return
	}
	if scenario(w, r) {
		return
	}
	s.reset()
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

// GetPassPlan returns the demo member's saved Pass Plan (nulls until one is saved).
func (s *Server) GetPassPlan(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.passPlan == nil {
		api.WriteJSON(w, http.StatusOK, api.PassPlan{State: json.RawMessage("null")})
		return
	}
	api.WriteJSON(w, http.StatusOK, api.PassPlan{State: s.passPlan, UpdatedAt: api.TimePtr(s.planAt)})
}

// PutPassPlan keeps the demo member's Pass Plan in memory, with the real server's checks.
func (s *Server) PutPassPlan(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		State json.RawMessage `json:"state"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	state := bytes.TrimSpace(in.State)
	if len(state) == 0 || state[0] != '{' || len(state) > api.PassPlanMaxStateBytes {
		api.InvalidRequest(w)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.passPlan = append(json.RawMessage(nil), state...)
	s.planAt = s.now()
	api.WriteJSON(w, http.StatusOK, api.PassPlan{State: s.passPlan, UpdatedAt: api.TimePtr(s.planAt)})
}
