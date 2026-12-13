package api

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"maps"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"
)

// okEndpoints answers 200 everywhere, so tests see only what the middleware decides.
type okEndpoints struct{}

func ok(w http.ResponseWriter, _ *http.Request) { WriteJSON(w, 200, map[string]bool{"ok": true}) }

func (okEndpoints) Health(w http.ResponseWriter, r *http.Request)             { ok(w, r) }
func (okEndpoints) ScheduledCleanup(w http.ResponseWriter, r *http.Request)   { ok(w, r) }
func (okEndpoints) Me(w http.ResponseWriter, r *http.Request)                 { ok(w, r) }
func (okEndpoints) AuthConfig(w http.ResponseWriter, r *http.Request)         { ok(w, r) }
func (okEndpoints) SignUp(w http.ResponseWriter, r *http.Request)             { ok(w, r) }
func (okEndpoints) VerifyEmail(w http.ResponseWriter, r *http.Request)        { ok(w, r) }
func (okEndpoints) ResendVerification(w http.ResponseWriter, r *http.Request) { ok(w, r) }
func (okEndpoints) SignIn(w http.ResponseWriter, r *http.Request)             { ok(w, r) }
func (okEndpoints) SignOut(w http.ResponseWriter, r *http.Request)            { ok(w, r) }
func (okEndpoints) ForgotPassword(w http.ResponseWriter, r *http.Request)     { ok(w, r) }
func (okEndpoints) ResetPassword(w http.ResponseWriter, r *http.Request)      { ok(w, r) }
func (okEndpoints) Reauth(w http.ResponseWriter, r *http.Request)             { ok(w, r) }
func (okEndpoints) ChangePassword(w http.ResponseWriter, r *http.Request)     { ok(w, r) }
func (okEndpoints) UpdateAccount(w http.ResponseWriter, r *http.Request)      { ok(w, r) }
func (okEndpoints) RevokeAllSessions(w http.ResponseWriter, r *http.Request)  { ok(w, r) }
func (okEndpoints) DeleteAccount(w http.ResponseWriter, r *http.Request)      { ok(w, r) }
func (okEndpoints) ListContent(w http.ResponseWriter, r *http.Request)        { ok(w, r) }
func (okEndpoints) GetContent(w http.ResponseWriter, r *http.Request)         { ok(w, r) }
func (okEndpoints) PutProgress(w http.ResponseWriter, r *http.Request)        { ok(w, r) }

// cookieResolver signs in when the cookie "s" is present; "fresh" also sets a recent password proof.
type cookieResolver struct{ now time.Time }

func (c cookieResolver) Resolve(_ http.ResponseWriter, r *http.Request) *Principal {
	ck, err := r.Cookie("s")
	if err != nil {
		return nil
	}
	p := &Principal{UserID: "u1", SessionID: "s1"}
	if ck.Value == "fresh" {
		p.LastAuthAt = c.now.Add(-time.Minute)
	}
	return p
}

const origin = "http://localhost:3000"

func testRouter() http.Handler {
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	return NewRouter(Routes(okEndpoints{}), Options{
		PublicOrigin: origin, Resolver: cookieResolver{now}, Now: func() time.Time { return now }, CronSecret: cronSecret,
	})
}

const cronSecret = "router-test-cron-secret"

func send(h http.Handler, method, target, cookie string, hdr map[string]string, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "http://api.test"+target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if method != "GET" && method != "HEAD" {
		req.Header.Set("Origin", origin)
	}
	for k, v := range hdr {
		if v == "" {
			req.Header.Del(k)
		} else {
			req.Header.Set(k, v)
		}
	}
	if cookie != "" {
		req.Header.Set("Cookie", "s="+cookie)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func examplePath(rt Route) string {
	if rt.Example != "" {
		return rt.Example
	}
	return rt.Path
}

// The allowlist must be exactly the contract's (members-api.md §1).
func TestPublicAllowlistMatchesContract(t *testing.T) {
	want := []string{
		"GET /api/health", "GET /api/me", "GET /api/auth/config",
		"POST /api/auth/sign-up", "POST /api/auth/verify-email", "POST /api/auth/verify-email/resend",
		"POST /api/auth/sign-in", "POST /api/auth/sign-out",
		"POST /api/auth/password/forgot", "POST /api/auth/password/reset",
	}
	got := slices.Sorted(maps.Keys(PublicRoutes))
	slices.Sort(want)
	if !slices.Equal(got, want) {
		t.Fatalf("PublicRoutes = %v\nwant %v", got, want)
	}
	for k, why := range PublicRoutes {
		if strings.TrimSpace(why) == "" {
			t.Errorf("public route %s has no reason", k)
		}
	}
}

func TestEveryRouteHasExampleForWildcards(t *testing.T) {
	for _, rt := range Routes(okEndpoints{}) {
		if strings.Contains(rt.Path, "{") && (rt.Example == "" || strings.Contains(rt.Example, "{")) {
			t.Errorf("%s needs a concrete Example path", rt.Key())
		}
		if strings.HasSuffix(rt.Path, "/") {
			t.Errorf("%s: paths have no trailing slash", rt.Key())
		}
		if rt.Method == "GET" && rt.Access == StepUp {
			t.Errorf("%s: GET routes never change state", rt.Key())
		}
	}
}

// Route walk (anonymous): every non-public route is 401; public routes are reachable.
func TestRouteWalkAnonymous(t *testing.T) {
	h := testRouter()
	for _, rt := range Routes(okEndpoints{}) {
		rec := send(h, rt.Method, examplePath(rt), "", nil, `{}`)
		if rt.Access == Public {
			if rec.Code != 200 {
				t.Errorf("%s anonymous = %d, want 200 (public)", rt.Key(), rec.Code)
			}
			continue
		}
		if rec.Code != 401 || !strings.Contains(rec.Body.String(), `"unauthenticated"`) {
			t.Errorf("%s anonymous = %d %s, want 401 unauthenticated", rt.Key(), rec.Code, rec.Body)
		}
	}
}

func TestStepUp(t *testing.T) {
	h := testRouter()
	if rec := send(h, "DELETE", "/api/account", "stale", nil, ""); rec.Code != 403 || !strings.Contains(rec.Body.String(), `"reauth_required"`) || !strings.Contains(rec.Body.String(), `"methods":["password"]`) {
		t.Fatalf("stale session: %d %s", rec.Code, rec.Body)
	}
	if rec := send(h, "DELETE", "/api/account", "fresh", nil, ""); rec.Code != 200 {
		t.Fatalf("fresh session: %d %s", rec.Code, rec.Body)
	}
}

func TestPathTricks(t *testing.T) {
	h := testRouter()
	cases := []struct {
		method, path, cookie string
		want                 int
	}{
		{"POST", "/api/Auth/sign-in", "", 401},
		{"GET", "/api/Content", "", 401},
		{"GET", "/api/Content", "x", 404},
		{"POST", "/api/authx", "", 401},
		{"POST", "/api/auth/sign-in/", "", 401}, // no trailing slash variant
		{"GET", "/api/health/", "", 401},
		{"GET", "/api/content/", "", 401},
		{"GET", "/api/content/x/", "x", 404},
		{"GET", "/api/auth/../content", "", 400},
		{"GET", "/api/auth/./config", "", 400},
		{"GET", "/api/auth/%2e%2e/content", "", 400},
		{"GET", "/api/auth/%2E%2E/content", "x", 400},
		{"GET", "/api/content%2Fx", "", 400},
		{"GET", "/api/content/a%2Fb", "x", 400},
		{"GET", "/api/content/a%5Cb", "", 400},
		{"GET", "/api//content", "", 400},
		{"GET", "/api/me%00", "", 400},
		{"GET", "/api/nope", "", 401},
		{"GET", "/api/nope", "x", 404},
		{"POST", "/api/health", "", 401}, // wrong method falls to the catch-all, not 405
		{"PUT", "/api/content/x", "x", 404},
		{"OPTIONS", "/api/me", "", 401},
		{"GET", "/", "", 401},
	}
	for _, c := range cases {
		rec := send(h, c.method, c.path, c.cookie, nil, "")
		if rec.Code != c.want {
			t.Errorf("%s %s (cookie %q) = %d %s, want %d", c.method, c.path, c.cookie, rec.Code, strings.TrimSpace(rec.Body.String()), c.want)
		}
	}
}

func TestOriginAndContentType(t *testing.T) {
	h := testRouter()
	for _, o := range []string{"", "null", "http://evil.example", "http://localhost:3000/", "https://localhost:3000", "http://localhost:8080"} {
		rec := send(h, "POST", "/api/auth/sign-in", "", map[string]string{"Origin": o}, `{}`)
		if o == "" {
			rec = send(h, "POST", "/api/auth/sign-in", "", map[string]string{"Origin": ""}, `{}`)
		}
		if rec.Code != 403 || !strings.Contains(rec.Body.String(), `"bad_origin"`) {
			t.Errorf("Origin %q: %d %s, want 403 bad_origin", o, rec.Code, rec.Body)
		}
	}
	for _, m := range []string{"PUT", "PATCH", "DELETE"} {
		if rec := send(h, m, "/api/account", "fresh", map[string]string{"Origin": "http://evil.example"}, ""); rec.Code != 403 {
			t.Errorf("%s with a foreign Origin = %d, want 403", m, rec.Code)
		}
	}
	if rec := send(h, "GET", "/api/me", "", nil, ""); rec.Code != 200 {
		t.Errorf("GET without Origin = %d, want 200", rec.Code)
	}
	rec := send(h, "POST", "/api/auth/sign-in", "", map[string]string{"Content-Type": "text/plain"}, `{}`)
	if rec.Code != 415 || !strings.Contains(rec.Body.String(), "unsupported_media_type") {
		t.Errorf("text/plain body = %d %s, want 415", rec.Code, rec.Body)
	}
	rec = send(h, "POST", "/api/auth/sign-in", "", map[string]string{"Content-Type": "application/x-www-form-urlencoded"}, `a=b`)
	if rec.Code != 415 {
		t.Errorf("form body = %d, want 415", rec.Code)
	}
	if rec := send(h, "POST", "/api/auth/sign-in", "", map[string]string{"Content-Type": "application/json; charset=utf-8"}, `{}`); rec.Code != 200 {
		t.Errorf("json with charset = %d, want 200", rec.Code)
	}
	if rec := send(h, "POST", "/api/auth/sign-out", "", nil, ""); rec.Code != 200 {
		t.Errorf("POST with no body and no Content-Type = %d, want 200", rec.Code)
	}
}

func TestSecurityHeadersOnEveryResponse(t *testing.T) {
	h := testRouter()
	for _, target := range []string{"/api/health", "/api/nope", "/api/content", "/api/%2e%2e"} {
		rec := send(h, "GET", target, "", nil, "")
		for k, v := range map[string]string{
			"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
			"Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
		} {
			if got := rec.Header().Get(k); got != v {
				t.Errorf("%s: %s = %q, want %q", target, k, got, v)
			}
		}
	}
}

func TestCurrentUserFailsClosed(t *testing.T) {
	req := httptest.NewRequest("GET", "/", nil)
	if _, err := CurrentUser(req.Context()); err == nil {
		t.Fatal("no principal: want error")
	}
	for _, p := range []*Principal{nil, {}, {UserID: "u"}, {SessionID: "s"}} {
		if _, err := CurrentUser(WithPrincipal(req.Context(), p)); err == nil {
			t.Errorf("principal %+v: want error", p)
		}
	}
}

func TestNewRouterPanicsOnAllowlistMismatch(t *testing.T) {
	mustPanic := func(name string, routes []Route) {
		t.Helper()
		defer func() {
			if recover() == nil {
				t.Errorf("%s: NewRouter did not panic", name)
			}
		}()
		NewRouter(routes, Options{})
	}
	routes := Routes(okEndpoints{})
	unlisted := append(slices.Clone(routes), Route{Method: "GET", Path: "/api/secret", Access: Public, Handler: ok})
	mustPanic("public route not in PublicRoutes", unlisted)
	demoted := slices.Clone(routes)
	demoted[0].Access = Session // /api/health stays in PublicRoutes
	mustPanic("PublicRoutes names a non-public route", demoted)
	mustPanic("duplicate", append(slices.Clone(routes), routes[len(routes)-1]))
}

func TestCookies(t *testing.T) {
	now := time.Now()
	for _, secure := range []bool{false, true} {
		c := Cookies{Name: "deb_session", Secure: secure}
		if secure {
			c.Name = "__Host-deb_session"
		}
		rec := httptest.NewRecorder()
		c.Set(rec, "tok", now.Add(30*24*time.Hour), now)
		cks := (&http.Response{Header: rec.Header()}).Cookies()
		if len(cks) != 2 {
			t.Fatalf("want 2 cookies, got %d", len(cks))
		}
		sess, hint := cks[0], cks[1]
		if sess.Name != c.Name || !sess.HttpOnly || sess.Secure != secure || sess.Path != "/" || sess.Domain != "" || sess.SameSite != http.SameSiteLaxMode || sess.MaxAge != 30*24*3600 {
			t.Errorf("session cookie %+v", sess)
		}
		if hint.Name != NavHintCookie || hint.Value != "1" || hint.HttpOnly || hint.Secure != secure || hint.MaxAge != sess.MaxAge {
			t.Errorf("hint cookie %+v", hint)
		}
		rec = httptest.NewRecorder()
		c.Clear(rec)
		for _, ck := range (&http.Response{Header: rec.Header()}).Cookies() {
			if ck.MaxAge >= 0 || ck.Value != "" {
				t.Errorf("clear: %+v", ck)
			}
		}
	}
}

// No code may register handlers except router.go: the route table is the only way in.
func TestOnlyRouterRegistersHandlers(t *testing.T) {
	root := filepath.Join("..", "..")
	fset := token.NewFileSet()
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() && (d.Name() == "data" || d.Name() == "bin" || strings.HasPrefix(d.Name(), ".")) && path != root {
			return filepath.SkipDir
		}
		if d.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		if filepath.ToSlash(path) == "../../internal/api/router.go" {
			return nil
		}
		f, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			return err
		}
		ast.Inspect(f, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			if sel, ok := call.Fun.(*ast.SelectorExpr); ok {
				switch sel.Sel.Name {
				case "Handle", "HandleFunc":
					t.Errorf("%s: %s() outside internal/api/router.go; add a row to the route table instead", fset.Position(call.Pos()), sel.Sel.Name)
				}
			}
			return true
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// The Endpoints interface and the route table must stay in step.
func TestRoutesCoverEndpoints(t *testing.T) {
	n := reflect.TypeFor[Endpoints]().NumMethod()
	if got := len(Routes(okEndpoints{})); got != n {
		t.Fatalf("%d routes for %d Endpoints methods", got, n)
	}
}

// Cron routes run only with the CRON_SECRET bearer token; anything else gets the same 401 as an
// unknown route, session or not.
func TestCronAccess(t *testing.T) {
	h := testRouter()
	var cron []Route
	for _, rt := range Routes(okEndpoints{}) {
		if rt.Access == Cron {
			cron = append(cron, rt)
		}
	}
	if len(cron) == 0 {
		t.Fatal("no Cron routes")
	}
	for _, rt := range cron {
		for name, hdr := range map[string]map[string]string{
			"no token":      nil,
			"wrong token":   {"Authorization": "Bearer nope"},
			"no Bearer":     {"Authorization": cronSecret},
			"basic":         {"Authorization": "Basic " + cronSecret},
			"token + extra": {"Authorization": "Bearer " + cronSecret + "x"},
		} {
			for _, cookie := range []string{"", "fresh"} {
				rec := send(h, rt.Method, examplePath(rt), cookie, hdr, "")
				if rec.Code != 401 || !strings.Contains(rec.Body.String(), `"unauthenticated"`) {
					t.Errorf("%s %s, cookie %q = %d %s, want 401 unauthenticated", rt.Key(), name, cookie, rec.Code, rec.Body)
				}
			}
		}
		if rec := send(h, rt.Method, examplePath(rt), "", map[string]string{"Authorization": "Bearer " + cronSecret}, ""); rec.Code != 200 {
			t.Errorf("%s with the secret = %d %s, want 200", rt.Key(), rec.Code, rec.Body)
		}
	}
	// With no secret configured, Cron routes never run, even for "Bearer ".
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	open := NewRouter(Routes(okEndpoints{}), Options{PublicOrigin: origin, Resolver: cookieResolver{now}, Now: func() time.Time { return now }})
	for _, rt := range cron {
		if rec := send(open, rt.Method, examplePath(rt), "", map[string]string{"Authorization": "Bearer "}, ""); rec.Code != 401 {
			t.Errorf("%s with no secret configured = %d, want 401", rt.Key(), rec.Code)
		}
	}
}

// ExtraOrigins (preview deployments' own URLs) pass the Origin check too; nothing else does.
func TestExtraOrigins(t *testing.T) {
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	h := NewRouter(Routes(okEndpoints{}), Options{
		PublicOrigin: "https://deb-git-feature.vercel.app", ExtraOrigins: []string{"https://deb-abc123.vercel.app"},
		Resolver: cookieResolver{now}, Now: func() time.Time { return now },
	})
	for o, want := range map[string]int{
		"https://deb-git-feature.vercel.app": 200,
		"https://deb-abc123.vercel.app":      200,
		"https://deb-other.vercel.app":       403,
		"http://deb-abc123.vercel.app":       403,
		"":                                   403,
	} {
		if rec := send(h, "POST", "/api/auth/sign-in", "", map[string]string{"Origin": o}, `{}`); rec.Code != want {
			t.Errorf("Origin %q = %d, want %d", o, rec.Code, want)
		}
	}
}
