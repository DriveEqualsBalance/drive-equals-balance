// Package api holds what the real server and the stub share: the route table (the only place
// routes are declared), the deny-by-default middleware, cookies and the JSON/error helpers.
//
// The contract is docs/specs/members-api.md. Adding a route means adding a method to Endpoints
// and a row to Routes; making it public also needs a row in public_routes.go.
package api

import "net/http"

// Access says what a route needs before its handler runs. The zero value is Session, so a route
// is only public if someone writes Access: Public (and lists it in public_routes.go).
type Access int

const (
	// Session: a valid session is required (401 unauthenticated otherwise).
	Session Access = iota
	// Public: anyone may call it. Must also be listed in PublicRoutes.
	Public
	// StepUp: a session whose last password proof is within the step-up window
	// (403 reauth_required otherwise).
	StepUp
	// Cron: only Vercel's scheduler, which sends "Authorization: Bearer <CRON_SECRET>". Sessions
	// don't count; without the token the answer is the same 401 as an unknown route.
	Cron
)

func (a Access) String() string {
	switch a {
	case Public:
		return "public"
	case StepUp:
		return "step-up"
	case Cron:
		return "cron"
	default:
		return "session"
	}
}

// Route is one row of the table. Example is a concrete path for tests when Path has wildcards.
type Route struct {
	Method  string
	Path    string
	Access  Access
	Example string
	Handler http.HandlerFunc
}

// Key is the ServeMux pattern, e.g. "GET /api/health".
func (r Route) Key() string { return r.Method + " " + r.Path }

// Endpoints is implemented by the real server (internal/server) and the stub (internal/stub), so
// the compiler checks that both serve every route in the contract.
type Endpoints interface {
	Health(http.ResponseWriter, *http.Request)
	Me(http.ResponseWriter, *http.Request)
	AuthConfig(http.ResponseWriter, *http.Request)
	SignUp(http.ResponseWriter, *http.Request)
	VerifyEmail(http.ResponseWriter, *http.Request)
	ResendVerification(http.ResponseWriter, *http.Request)
	SignIn(http.ResponseWriter, *http.Request)
	SignOut(http.ResponseWriter, *http.Request)
	ForgotPassword(http.ResponseWriter, *http.Request)
	ResetPassword(http.ResponseWriter, *http.Request)
	Reauth(http.ResponseWriter, *http.Request)
	ChangePassword(http.ResponseWriter, *http.Request)
	UpdateAccount(http.ResponseWriter, *http.Request)
	RevokeAllSessions(http.ResponseWriter, *http.Request)
	DeleteAccount(http.ResponseWriter, *http.Request)
	ListContent(http.ResponseWriter, *http.Request)
	GetContent(http.ResponseWriter, *http.Request)
	PutProgress(http.ResponseWriter, *http.Request)
	ScheduledCleanup(http.ResponseWriter, *http.Request)
}

// Routes is the route table (docs/specs/members-api.md §3). Paths have no trailing slash.
func Routes(e Endpoints) []Route {
	return []Route{
		{Method: "GET", Path: "/api/health", Access: Public, Handler: e.Health},
		{Method: "GET", Path: "/api/me", Access: Public, Handler: e.Me},
		{Method: "GET", Path: "/api/auth/config", Access: Public, Handler: e.AuthConfig},
		{Method: "POST", Path: "/api/auth/sign-up", Access: Public, Handler: e.SignUp},
		{Method: "POST", Path: "/api/auth/verify-email", Access: Public, Handler: e.VerifyEmail},
		{Method: "POST", Path: "/api/auth/verify-email/resend", Access: Public, Handler: e.ResendVerification},
		{Method: "POST", Path: "/api/auth/sign-in", Access: Public, Handler: e.SignIn},
		{Method: "POST", Path: "/api/auth/sign-out", Access: Public, Handler: e.SignOut},
		{Method: "POST", Path: "/api/auth/password/forgot", Access: Public, Handler: e.ForgotPassword},
		{Method: "POST", Path: "/api/auth/password/reset", Access: Public, Handler: e.ResetPassword},

		{Method: "POST", Path: "/api/account/reauth", Access: Session, Handler: e.Reauth},
		{Method: "POST", Path: "/api/account/password", Access: Session, Handler: e.ChangePassword},
		{Method: "PATCH", Path: "/api/account", Access: Session, Handler: e.UpdateAccount},
		{Method: "DELETE", Path: "/api/account/sessions", Access: Session, Handler: e.RevokeAllSessions},
		{Method: "DELETE", Path: "/api/account", Access: StepUp, Handler: e.DeleteAccount},

		{Method: "GET", Path: "/api/content", Access: Session, Handler: e.ListContent},
		{Method: "GET", Path: "/api/content/{slug}", Access: Session, Example: "/api/content/roundabouts-101", Handler: e.GetContent},
		{Method: "PUT", Path: "/api/progress/{slug}", Access: Session, Example: "/api/progress/roundabouts-101", Handler: e.PutProgress},

		// GET because that's what the scheduler sends without an Origin header; the bearer token,
		// not the method, is what protects it.
		{Method: "GET", Path: "/api/internal/cleanup", Access: Cron, Handler: e.ScheduledCleanup},
	}
}
