package api

// PublicRoutes is the public allowlist: every route that can be called without a signed-in member, and why.
// It must match the routes marked Public in Routes exactly; NewRouter panics otherwise.
//
// Adding a row needs a code-review sign-off, and the PR has to say why (spec §5.6).
var PublicRoutes = map[string]string{
	"GET /api/health": "uptime check; returns no data",
	"GET /api/me":     "returns {user: null} when signed out, so the nav can show Sign in",
}
