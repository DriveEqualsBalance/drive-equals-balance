package api

// PublicRoutes is the public allowlist: every route that can be called without a session, and why.
// It must match the routes marked Public in Routes exactly; NewRouter panics otherwise.
//
// Adding a row needs a code-review sign-off, and the PR has to say why (spec §5.6).
var PublicRoutes = map[string]string{
	"GET /api/health":                    "uptime check; returns no data",
	"GET /api/me":                        "returns {user: null} when signed out, so the nav can show Sign in",
	"GET /api/auth/config":               "sign-up mode and password limits for the forms; no user data",
	"POST /api/auth/sign-up":             "creating an account; identical 202 for every email",
	"POST /api/auth/verify-email":        "proving the email with the 6-digit code; this is what creates the first session",
	"POST /api/auth/verify-email/resend": "a new code for an unverified account; identical 202 for every email",
	"POST /api/auth/sign-in":             "signing in with email and password",
	"POST /api/auth/sign-out":            "idempotent; clears whatever cookie the browser has",
	"POST /api/auth/password/forgot":     "requesting a reset link; identical 202 for every email",
	"POST /api/auth/password/reset":      "setting a new password with the single-use token from the link",
}
