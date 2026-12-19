package api

import (
	"crypto/subtle"
	"fmt"
	"log"
	"net"
	"net/http"
	"runtime/debug"
	"slices"
	"strings"
	"time"
)

// SessionResolver turns the request's credentials into a Principal (or nil). The real server reads
// only "Authorization: Bearer <Neon Auth JWT>".
type SessionResolver interface {
	Resolve(w http.ResponseWriter, r *http.Request) *Principal
}

// Options configures NewRouter.
type Options struct {
	PublicOrigin string          // exact Origin required on unsafe methods, e.g. http://localhost:3000
	ExtraOrigins []string        // also accepted (a Vercel preview's own deployment URLs)
	CronSecret   string          // bearer token for Cron routes; empty means they never run
	Resolver     SessionResolver // resolves the session once per request
	TrustProxy   bool            // take the client IP from X-Forwarded-For (only behind our own proxy)
	HSTS         bool            // send Strict-Transport-Security (production)
	Now          func() time.Time
}

// NewRouter builds the /api handler from the route table. It is the only code that registers
// routes on a mux (a test enforces that). It panics if the table and PublicRoutes disagree.
//
// Middleware, outermost first: recover → security headers and no-store → client IP → path guard →
// Origin check (unsafe methods; SignedWebhooks may omit Origin) → JSON content type → body limit →
// identity resolve → mux → per-route access check → handler. Anything that matches no route gets 401 when anonymous and
// 404 when signed in.
func NewRouter(routes []Route, opt Options) http.Handler {
	if opt.Now == nil {
		opt.Now = time.Now
	}
	checkPublic(routes)

	mux := http.NewServeMux()
	for _, rt := range routes {
		mux.Handle(rt.Key(), guard(rt, opt))
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if _, err := CurrentUser(r.Context()); err != nil {
			Unauthenticated(w)
			return
		}
		NotFound(w)
	})

	var h http.Handler = mux
	h = resolveSession(h, opt.Resolver)
	h = requestChecks(h, append([]string{opt.PublicOrigin}, opt.ExtraOrigins...), SignedWebhooks)
	h = clientIP(h, opt.TrustProxy)
	h = securityHeaders(h, opt.HSTS)
	h = recoverPanics(h)
	return h
}

func checkPublic(routes []Route) {
	seen := map[string]bool{}
	for _, rt := range routes {
		if seen[rt.Key()] {
			panic("api: duplicate route " + rt.Key())
		}
		seen[rt.Key()] = true
		_, listed := PublicRoutes[rt.Key()]
		if (rt.Access == Public) != listed {
			panic(fmt.Sprintf("api: route %s is %s but PublicRoutes listed=%v", rt.Key(), rt.Access, listed))
		}
		if rt.Handler == nil {
			panic("api: route " + rt.Key() + " has no handler")
		}
	}
	for k := range PublicRoutes {
		if !seen[k] {
			panic("api: PublicRoutes names a route that does not exist: " + k)
		}
	}
	for k := range SignedWebhooks {
		if _, public := PublicRoutes[k]; !public || !seen[k] {
			panic("api: SignedWebhooks names a route that is not a public route: " + k)
		}
	}
}

// guard wraps a route's handler with its access rule.
func guard(rt Route, opt Options) http.Handler {
	if rt.Access == Public {
		return rt.Handler
	}
	if rt.Access == Cron {
		want := []byte("Bearer " + opt.CronSecret)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			got := []byte(r.Header.Get("Authorization"))
			if opt.CronSecret == "" || subtle.ConstantTimeCompare(got, want) != 1 {
				Unauthenticated(w)
				return
			}
			rt.Handler(w, r)
		})
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := CurrentUser(r.Context()); err != nil {
			Unauthenticated(w)
			return
		}
		rt.Handler(w, r)
	})
}

// PathOK rejects raw-path tricks before routing: any percent-encoding (our paths and slugs never
// need it, and ServeMux would decode %2F inside a wildcard), empty segments, backslashes and dot
// segments (ServeMux does not clean %2e%2e).
func PathOK(r *http.Request) bool {
	p := r.URL.EscapedPath()
	if p == "" || p[0] != '/' || strings.ContainsAny(p, "%\\") || strings.Contains(p, "//") {
		return false
	}
	for _, seg := range strings.Split(p, "/") {
		if seg == "." || seg == ".." {
			return false
		}
	}
	return true
}

func isUnsafe(method string) bool {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return false
	}
	return true
}

// requestChecks rejects bad paths, then, for unsafe methods, a missing or foreign Origin and a
// non-JSON body, and caps the body. webhooks (exact "METHOD /path" keys) may omit Origin and send
// up to WebhookMaxBodyBytes; nothing else about them is relaxed.
func requestChecks(next http.Handler, origins []string, webhooks map[string]bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !PathOK(r) {
			InvalidRequest(w)
			return
		}
		webhook := webhooks[r.Method+" "+r.URL.Path]
		if isUnsafe(r.Method) {
			o := r.Header.Get("Origin")
			if (o == "" && !webhook) || (o != "" && !slices.Contains(origins, o)) {
				BadOrigin(w)
				return
			}
			if (r.ContentLength > 0 || len(r.TransferEncoding) > 0) && !isJSON(r.Header.Get("Content-Type")) {
				UnsupportedMediaType(w)
				return
			}
		}
		limit := int64(MaxBodyBytes)
		if webhook {
			limit = WebhookMaxBodyBytes
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		next.ServeHTTP(w, r)
	})
}

func resolveSession(next http.Handler, res SessionResolver) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if res != nil {
			if p := res.Resolve(w, r); p != nil {
				r = r.WithContext(WithPrincipal(r.Context(), p))
			}
		}
		next.ServeHTTP(w, r)
	})
}

func clientIP(next http.Handler, trustProxy bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := ""
		if trustProxy {
			if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
				ip = strings.TrimSpace(strings.Split(xff, ",")[0])
			}
		}
		if ip == "" {
			host, _, err := net.SplitHostPort(r.RemoteAddr)
			if err != nil {
				host = r.RemoteAddr
			}
			ip = host
		}
		ctx := r.Context()
		ctx = contextWithIP(ctx, ip)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func securityHeaders(next http.Handler, hsts bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Cache-Control", "no-store")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		if hsts {
			h.Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
		}
		next.ServeHTTP(w, r)
	})
}

func recoverPanics(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				if v == http.ErrAbortHandler {
					panic(v)
				}
				log.Printf("panic: %v\n%s", v, debug.Stack())
				InternalError(w)
			}
		}()
		next.ServeHTTP(w, r)
	})
}
