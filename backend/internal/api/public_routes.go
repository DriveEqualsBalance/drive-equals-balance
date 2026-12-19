package api

// PublicRoutes is the public allowlist: every route that can be called without a signed-in member, and why.
// It must match the routes marked Public in Routes exactly; NewRouter panics otherwise.
//
// Adding a row needs a code-review sign-off, and the PR has to say why (spec §5.6).
var PublicRoutes = map[string]string{
	"GET /api/health":         "uptime check; returns no data",
	"GET /api/me":             "returns {user: null} when signed out, so the nav can show Sign in",
	"POST /api/webhooks/neon": "Neon Auth's webhooks; the handler accepts only a valid Neon signature (fails closed without NEON_AUTH_BASE_URL)",
}

// SignedWebhooks are the routes a server calls, not a browser, authenticated by the sender's
// signature inside the handler. For these alone (exact method and path) the router accepts an
// unsafe request with no Origin header, and allows a body of up to WebhookMaxBodyBytes. A
// foreign Origin is still refused (a browser always sends one on a cross-site POST), and the body
// must still be JSON. Each must also be a Public route; NewRouter panics otherwise.
var SignedWebhooks = map[string]bool{
	"POST /api/webhooks/neon": true,
}

// WebhookMaxBodyBytes caps a SignedWebhooks body.
const WebhookMaxBodyBytes = 64 << 10
