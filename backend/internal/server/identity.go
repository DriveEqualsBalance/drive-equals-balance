package server

import (
	"net/http"
	"strings"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
)

// Resolve implements api.SessionResolver. The only credential is a Neon Auth JWT in
// "Authorization: Bearer <token>", verified against this branch's JWKS (iss and aud pinned to
// NEON_AUTH_BASE_URL, so a token from another branch fails). Cookies are ignored entirely and
// nothing is written to the response. Anything malformed or unverifiable is simply no identity,
// and so is everything when there is no verifier (NEON_AUTH_BASE_URL unset: fail closed).
// The user id is the identity: real Neon tokens carry no sid or jti, so SessionID is usually empty.
func (s *Server) Resolve(_ http.ResponseWriter, r *http.Request) *api.Principal {
	if s.verifier == nil {
		return nil
	}
	token, ok := bearerToken(r.Header)
	if !ok {
		return nil
	}
	c, err := s.verifier.Verify(r.Context(), token)
	if err != nil || c.UserID == "" {
		return nil
	}
	return &api.Principal{UserID: c.UserID, SessionID: c.SessionID, SignedInAt: c.IssuedAt}
}

// bearerToken returns the token from exactly one Authorization header whose value is the
// scheme "Bearer" (any case), one space and exactly one token (no spaces or commas in it).
func bearerToken(h http.Header) (string, bool) {
	vals := h.Values("Authorization")
	if len(vals) != 1 {
		return "", false
	}
	scheme, token, found := strings.Cut(vals[0], " ")
	if !found || !strings.EqualFold(scheme, "Bearer") || token == "" || strings.ContainsAny(token, " \t,") {
		return "", false
	}
	return token, true
}
