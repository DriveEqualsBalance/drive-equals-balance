package api

import (
	"context"
	"errors"
	"net/http"
	"time"
)

// Principal is the signed-in member as resolved from the verified Neon Auth token
// (Authorization: Bearer), once per request.
type Principal struct {
	UserID string // the Neon Auth user id (the token's sub): this is the identity
	// SessionID is the token's sid (or jti) if it has one. Real Neon JWTs carry neither, so it
	// is normally empty: never require it or key anything on it.
	SessionID  string
	SignedInAt time.Time // the token's iat: when it was minted, which a refresh moves forward (not proof of a recent sign-in)
}

// ErrUnauthenticated is returned by CurrentUser when there is no signed-in user.
var ErrUnauthenticated = errors.New("unauthenticated")

type principalKey struct{}
type clientIPKey struct{}

// WithPrincipal returns ctx carrying p.
func WithPrincipal(ctx context.Context, p *Principal) context.Context {
	return context.WithValue(ctx, principalKey{}, p)
}

// CurrentUser returns the signed-in user. It fails closed: a missing or nil principal, or one with no user id, is
// ErrUnauthenticated, so a handler on a wrongly allowlisted route still refuses to run.
func CurrentUser(ctx context.Context) (*Principal, error) {
	p, _ := ctx.Value(principalKey{}).(*Principal)
	if p == nil || p.UserID == "" {
		return nil, ErrUnauthenticated
	}
	return p, nil
}

// MustUser is CurrentUser for handlers: on failure it writes 401 and returns ok=false.
func MustUser(w http.ResponseWriter, r *http.Request) (*Principal, bool) {
	p, err := CurrentUser(r.Context())
	if err != nil {
		Unauthenticated(w)
		return nil, false
	}
	return p, true
}

func contextWithIP(ctx context.Context, ip string) context.Context {
	return context.WithValue(ctx, clientIPKey{}, ip)
}

// WithClientIP is for tests that call handlers without the router.
func WithClientIP(r *http.Request, ip string) *http.Request {
	return r.WithContext(contextWithIP(r.Context(), ip))
}

// ClientIP is the caller's IP as decided by the middleware (X-Forwarded-For only when trusted).
func ClientIP(r *http.Request) string {
	ip, _ := r.Context().Value(clientIPKey{}).(string)
	return ip
}
