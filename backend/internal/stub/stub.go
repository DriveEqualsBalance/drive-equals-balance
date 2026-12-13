// Package stub serves every contract endpoint from fixtures, with no database, so the frontend
// can be built before the real server is ready. It runs the same route table and middleware as
// the real server (Origin check, 401 for unknown routes, step-up and so on).
//
// Error cases: send the header X-Stub-Scenario: <error code> on any request (see Scenarios).
// Fixtures: verify code 123456 is right, any other code is wrong. Reset token "good" is right,
// any other token is wrong. Sign-in with unverified@example.com gives email_not_verified and
// locked@example.com gives rate_limited. Any session cookie value counts as signed in.
package stub

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

// ScenarioHeader picks an error response.
const ScenarioHeader = "X-Stub-Scenario"

// Fixture values.
const (
	GoodCode  = "123456"
	GoodToken = "good"
)

// Scenarios lists the error codes X-Stub-Scenario accepts.
var Scenarios = map[string]func(http.ResponseWriter){
	"invalid_request":        api.InvalidRequest,
	"weak_password":          func(w http.ResponseWriter) { api.WeakPassword(w, []string{auth.ReasonTooShort}, 15) },
	"invalid_token":          api.InvalidToken,
	"unauthenticated":        api.Unauthenticated,
	"invalid_credentials":    api.InvalidCredentials,
	"email_not_verified":     api.EmailNotVerified,
	"forbidden":              func(w http.ResponseWriter) { api.Forbidden(w, "premium") },
	"reauth_required":        api.ReauthRequired,
	"bad_origin":             api.BadOrigin,
	"signup_closed":          api.SignupClosed,
	"not_found":              api.NotFound,
	"unsupported_media_type": api.UnsupportedMediaType,
	"rate_limited":           func(w http.ResponseWriter) { api.RateLimited(w, 30*time.Second) },
	"unavailable":            api.Unavailable,
}

// Server is the stub. Its state (name, progress) is in memory and shared by every caller.
type Server struct {
	cookies api.Cookies
	policy  auth.Policy
	now     func() time.Time

	mu       sync.Mutex
	email    string
	name     *string
	progress map[string]time.Time // slug -> completed at
}

// New returns a stub server.
func New(cookieName string) *Server {
	name := "Sam Rider"
	return &Server{
		cookies:  api.Cookies{Name: cookieName},
		policy:   auth.DefaultPolicy,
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

// Resolve implements api.SessionResolver: any session cookie means signed in, with a fresh
// password proof unless the scenario is reauth_required.
func (s *Server) Resolve(_ http.ResponseWriter, r *http.Request) *api.Principal {
	if s.cookies.Token(r) == "" {
		return nil
	}
	p := &api.Principal{UserID: "usr_stub", SessionID: "ses_stub", LastAuthAt: s.now()}
	if r.Header.Get(ScenarioHeader) == "reauth_required" {
		p.LastAuthAt = time.Time{}
	}
	return p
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

func (s *Server) signIn(w http.ResponseWriter, email string) {
	if email != "" {
		s.mu.Lock()
		s.email = strings.ToLower(strings.TrimSpace(email))
		s.mu.Unlock()
	}
	now := s.now()
	s.cookies.Set(w, "stub-session", now.Add(30*24*time.Hour), now)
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

func (s *Server) AuthConfig(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]any{
		"signUp": "open", "passwordMinLength": s.policy.Min, "passwordMaxLength": s.policy.Max,
		"methods": []string{"password"}, "turnstileSiteKey": nil,
	})
}

type credentials struct {
	Email    string  `json:"email"`
	Password string  `json:"password"`
	Name     *string `json:"name"`
	Code     string  `json:"code"`
	Token    string  `json:"token"`
}

func (s *Server) SignUp(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in credentials
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if !strings.Contains(in.Email, "@") || in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	if reasons := s.policy.Check(in.Password, in.Email); len(reasons) > 0 {
		api.WeakPassword(w, reasons, s.policy.Min)
		return
	}
	api.WriteJSON(w, http.StatusAccepted, map[string]bool{"ok": true})
}

func (s *Server) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in credentials
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Email == "" {
		api.InvalidRequest(w)
		return
	}
	if in.Code != GoodCode {
		api.InvalidToken(w)
		return
	}
	s.signIn(w, in.Email)
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": s.user()})
}

func (s *Server) ResendVerification(w http.ResponseWriter, r *http.Request) {
	s.accepted(w, r)
}

func (s *Server) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	s.accepted(w, r)
}

func (s *Server) accepted(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in credentials
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if !strings.Contains(in.Email, "@") {
		api.InvalidRequest(w)
		return
	}
	api.WriteJSON(w, http.StatusAccepted, map[string]bool{"ok": true})
}

func (s *Server) SignIn(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in credentials
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Email == "" || in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	switch strings.ToLower(in.Email) {
	case "unverified@example.com":
		api.EmailNotVerified(w)
		return
	case "locked@example.com":
		api.RateLimited(w, 15*time.Minute)
		return
	}
	s.signIn(w, in.Email)
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": s.user()})
}

func (s *Server) SignOut(w http.ResponseWriter, r *http.Request) {
	s.cookies.Clear(w)
	api.NoContent(w)
}

func (s *Server) ResetPassword(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in credentials
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Token != GoodToken {
		api.InvalidToken(w)
		return
	}
	if reasons := s.policy.Check(in.Password, s.user().Email); len(reasons) > 0 {
		api.WeakPassword(w, reasons, s.policy.Min)
		return
	}
	s.signIn(w, "")
	api.WriteJSON(w, http.StatusOK, map[string]any{"user": s.user()})
}

func (s *Server) Reauth(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in credentials
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Password == "" {
		api.InvalidRequest(w)
		return
	}
	api.WriteJSON(w, http.StatusOK, map[string]string{"reauthUntil": api.Time(s.now().Add(10 * time.Minute))})
}

func (s *Server) ChangePassword(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	var in struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.CurrentPassword == "" || in.NewPassword == "" {
		api.InvalidRequest(w)
		return
	}
	if reasons := s.policy.Check(in.NewPassword, s.user().Email); len(reasons) > 0 {
		api.WeakPassword(w, reasons, s.policy.Min)
		return
	}
	s.signIn(w, "")
	api.NoContent(w)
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
	s.cookies.Clear(w)
	api.NoContent(w)
}

func (s *Server) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	if scenario(w, r) {
		return
	}
	s.cookies.Clear(w)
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
