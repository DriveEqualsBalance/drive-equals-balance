package api

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io"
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

func (okEndpoints) Health(w http.ResponseWriter, r *http.Request)            { ok(w, r) }
func (okEndpoints) ScheduledCleanup(w http.ResponseWriter, r *http.Request)  { ok(w, r) }
func (okEndpoints) Me(w http.ResponseWriter, r *http.Request)                { ok(w, r) }
func (okEndpoints) DeleteAccountData(w http.ResponseWriter, r *http.Request) { ok(w, r) }
func (okEndpoints) NeonWebhook(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) ListContent(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) GetContent(w http.ResponseWriter, r *http.Request)        { ok(w, r) }
func (okEndpoints) PutProgress(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) GetPassPlan(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) PutPassPlan(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) StartQuiz(w http.ResponseWriter, r *http.Request)         { ok(w, r) }
func (okEndpoints) AnswerQuiz(w http.ResponseWriter, r *http.Request)        { ok(w, r) }
func (okEndpoints) StartTheory(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) CurrentTheory(w http.ResponseWriter, r *http.Request)     { ok(w, r) }
func (okEndpoints) LatestTheory(w http.ResponseWriter, r *http.Request)      { ok(w, r) }
func (okEndpoints) SaveTheoryAnswer(w http.ResponseWriter, r *http.Request)  { ok(w, r) }
func (okEndpoints) FinishTheory(w http.ResponseWriter, r *http.Request)      { ok(w, r) }
func (okEndpoints) StudyTheory(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) QuizHistory(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) StartTopicQuiz(w http.ResponseWriter, r *http.Request)    { ok(w, r) }
func (okEndpoints) AnswerTopicQuiz(w http.ResponseWriter, r *http.Request)   { ok(w, r) }
func (okEndpoints) TheoryProgress(w http.ResponseWriter, r *http.Request)    { ok(w, r) }
func (okEndpoints) CbtProgress(w http.ResponseWriter, r *http.Request)       { ok(w, r) }
func (okEndpoints) ExploreCbt(w http.ResponseWriter, r *http.Request)        { ok(w, r) }
func (okEndpoints) StartCbtRound(w http.ResponseWriter, r *http.Request)     { ok(w, r) }
func (okEndpoints) AnswerCbt(w http.ResponseWriter, r *http.Request)         { ok(w, r) }
func (okEndpoints) GetTheory(w http.ResponseWriter, r *http.Request)         { ok(w, r) }

// cookieResolver signs in when the test cookie "s" is present. (The real resolver reads a Bearer
// token; the router only cares whether a Principal comes back.)
type cookieResolver struct{ now time.Time }

func (c cookieResolver) Resolve(_ http.ResponseWriter, r *http.Request) *Principal {
	if _, err := r.Cookie("s"); err != nil {
		return nil
	}
	return &Principal{UserID: "u1", SessionID: "s1", SignedInAt: c.now.Add(-time.Hour)}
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
	want := []string{"GET /api/health", "GET /api/me", "POST /api/webhooks/neon"}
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

// There is no password step-up any more: a signed-in member reaches DELETE /api/account/data however
// long ago they signed in, and every route is Session, Public or Cron.
func TestNoStepUp(t *testing.T) {
	h := testRouter()
	if rec := send(h, "DELETE", "/api/account/data", "old-sign-in", nil, ""); rec.Code != 200 {
		t.Fatalf("signed in an hour ago: %d %s", rec.Code, rec.Body)
	}
	for _, rt := range Routes(okEndpoints{}) {
		switch rt.Access {
		case Session, Public, Cron:
		default:
			t.Errorf("%s has access %v", rt.Key(), rt.Access)
		}
	}
	for _, gone := range []string{"/api/account/reauth", "/api/account/password", "/api/auth/sign-in", "/api/auth/config", "/api/account"} {
		for _, rt := range Routes(okEndpoints{}) {
			if rt.Path == gone {
				t.Errorf("%s is still in the route table", rt.Key())
			}
		}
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
		rec := send(h, "PUT", "/api/progress/roundabouts-101", "x", map[string]string{"Origin": o}, `{}`)
		if o == "" {
			rec = send(h, "PUT", "/api/progress/roundabouts-101", "x", map[string]string{"Origin": ""}, `{}`)
		}
		if rec.Code != 403 || !strings.Contains(rec.Body.String(), `"bad_origin"`) {
			t.Errorf("Origin %q: %d %s, want 403 bad_origin", o, rec.Code, rec.Body)
		}
	}
	for _, m := range []string{"PUT", "PATCH", "DELETE"} {
		if rec := send(h, m, "/api/account/data", "fresh", map[string]string{"Origin": "http://evil.example"}, ""); rec.Code != 403 {
			t.Errorf("%s with a foreign Origin = %d, want 403", m, rec.Code)
		}
	}
	if rec := send(h, "GET", "/api/me", "", nil, ""); rec.Code != 200 {
		t.Errorf("GET without Origin = %d, want 200", rec.Code)
	}
	rec := send(h, "PUT", "/api/progress/roundabouts-101", "x", map[string]string{"Content-Type": "text/plain"}, `{}`)
	if rec.Code != 415 || !strings.Contains(rec.Body.String(), "unsupported_media_type") {
		t.Errorf("text/plain body = %d %s, want 415", rec.Code, rec.Body)
	}
	rec = send(h, "PUT", "/api/progress/roundabouts-101", "x", map[string]string{"Content-Type": "application/x-www-form-urlencoded"}, `a=b`)
	if rec.Code != 415 {
		t.Errorf("form body = %d, want 415", rec.Code)
	}
	if rec := send(h, "PUT", "/api/progress/roundabouts-101", "x", map[string]string{"Content-Type": "application/json; charset=utf-8"}, `{}`); rec.Code != 200 {
		t.Errorf("json with charset = %d, want 200", rec.Code)
	}
	if rec := send(h, "DELETE", "/api/account/data", "x", nil, ""); rec.Code != 200 {
		t.Errorf("DELETE with no body and no Content-Type = %d, want 200", rec.Code)
	}
}

// Neon calls POST /api/webhooks/neon server to server, with no Origin header. That one route (exact
// method and path) may omit Origin; a foreign Origin, a non-JSON body or any other route without
// Origin is still refused. Its body may be up to WebhookMaxBodyBytes, not MaxBodyBytes.
func TestWebhookOriginExemption(t *testing.T) {
	var gotBody int
	h := NewRouter(Routes(bodyLenEndpoints{&gotBody}), Options{PublicOrigin: origin, Resolver: cookieResolver{}})
	noOrigin := map[string]string{"Origin": ""}
	if rec := send(h, "POST", "/api/webhooks/neon", "", noOrigin, `{}`); rec.Code != 200 {
		t.Errorf("webhook without Origin = %d %s, want 200", rec.Code, rec.Body)
	}
	// Previews append Vercel's Deployment Protection bypass as a query string (Neon webhooks can't
	// send headers); the exemption matches method and path, so the route still applies.
	if rec := send(h, "POST", "/api/webhooks/neon?x-vercel-protection-bypass=abc", "", noOrigin, `{}`); rec.Code != 200 {
		t.Errorf("webhook with a bypass query string = %d %s, want 200", rec.Code, rec.Body)
	}
	big := `{"x":"` + strings.Repeat("a", 40<<10) + `"}`
	if rec := send(h, "POST", "/api/webhooks/neon", "", noOrigin, big); rec.Code != 200 || gotBody != len(big) {
		t.Errorf("40 KiB webhook body = %d (read %d of %d), want 200 and all of it", rec.Code, gotBody, len(big))
	}
	if rec := send(h, "POST", "/api/webhooks/neon", "", map[string]string{"Origin": "http://evil.example"}, `{}`); rec.Code != 403 {
		t.Errorf("webhook with a foreign Origin = %d, want 403", rec.Code)
	}
	if rec := send(h, "POST", "/api/webhooks/neon", "", map[string]string{"Origin": "", "Content-Type": "text/plain"}, `{}`); rec.Code != 415 {
		t.Errorf("webhook with text/plain = %d, want 415", rec.Code)
	}
	for _, c := range []struct{ method, path string }{
		{"PUT", "/api/webhooks/neon"}, {"DELETE", "/api/webhooks/neon"}, {"POST", "/api/webhooks/neon/"},
		{"POST", "/api/webhooks/neonx"}, {"POST", "/api/webhooks"}, {"PUT", "/api/progress/roundabouts-101"},
		{"DELETE", "/api/account/data"},
	} {
		if rec := send(h, c.method, c.path, "x", noOrigin, `{}`); rec.Code != 403 {
			t.Errorf("%s %s without Origin = %d, want 403", c.method, c.path, rec.Code)
		}
	}
	// Other routes keep the 36 KiB cap.
	if rec := send(h, "PUT", "/api/progress/roundabouts-101", "x", nil, big); gotBody >= len(big) && rec.Code == 200 {
		t.Errorf("a 40 KiB progress body was read whole")
	}
}

// bodyLenEndpoints is okEndpoints, but every handler reads the whole body and records its length.
type bodyLenEndpoints struct{ n *int }

func (e bodyLenEndpoints) read(w http.ResponseWriter, r *http.Request) {
	b, err := io.ReadAll(r.Body)
	*e.n = len(b)
	if err != nil {
		InvalidRequest(w)
		return
	}
	ok(w, r)
}
func (e bodyLenEndpoints) Health(w http.ResponseWriter, r *http.Request)            { e.read(w, r) }
func (e bodyLenEndpoints) ScheduledCleanup(w http.ResponseWriter, r *http.Request)  { e.read(w, r) }
func (e bodyLenEndpoints) Me(w http.ResponseWriter, r *http.Request)                { e.read(w, r) }
func (e bodyLenEndpoints) DeleteAccountData(w http.ResponseWriter, r *http.Request) { e.read(w, r) }
func (e bodyLenEndpoints) NeonWebhook(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) ListContent(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) GetContent(w http.ResponseWriter, r *http.Request)        { e.read(w, r) }
func (e bodyLenEndpoints) PutProgress(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) GetPassPlan(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) PutPassPlan(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) StartQuiz(w http.ResponseWriter, r *http.Request)         { e.read(w, r) }
func (e bodyLenEndpoints) AnswerQuiz(w http.ResponseWriter, r *http.Request)        { e.read(w, r) }
func (e bodyLenEndpoints) StartTheory(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) CurrentTheory(w http.ResponseWriter, r *http.Request)     { e.read(w, r) }
func (e bodyLenEndpoints) LatestTheory(w http.ResponseWriter, r *http.Request)      { e.read(w, r) }
func (e bodyLenEndpoints) SaveTheoryAnswer(w http.ResponseWriter, r *http.Request)  { e.read(w, r) }
func (e bodyLenEndpoints) FinishTheory(w http.ResponseWriter, r *http.Request)      { e.read(w, r) }
func (e bodyLenEndpoints) StudyTheory(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) QuizHistory(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) StartTopicQuiz(w http.ResponseWriter, r *http.Request)    { e.read(w, r) }
func (e bodyLenEndpoints) AnswerTopicQuiz(w http.ResponseWriter, r *http.Request)   { e.read(w, r) }
func (e bodyLenEndpoints) TheoryProgress(w http.ResponseWriter, r *http.Request)    { e.read(w, r) }
func (e bodyLenEndpoints) CbtProgress(w http.ResponseWriter, r *http.Request)       { e.read(w, r) }
func (e bodyLenEndpoints) ExploreCbt(w http.ResponseWriter, r *http.Request)        { e.read(w, r) }
func (e bodyLenEndpoints) StartCbtRound(w http.ResponseWriter, r *http.Request)     { e.read(w, r) }
func (e bodyLenEndpoints) AnswerCbt(w http.ResponseWriter, r *http.Request)         { e.read(w, r) }
func (e bodyLenEndpoints) GetTheory(w http.ResponseWriter, r *http.Request)         { e.read(w, r) }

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
	for _, p := range []*Principal{nil, {}, {SessionID: "s"}} {
		if _, err := CurrentUser(WithPrincipal(req.Context(), p)); err == nil {
			t.Errorf("principal %+v: want error", p)
		}
	}
	// Real Neon tokens carry no session id: the user id alone is a signed-in member.
	if p, err := CurrentUser(WithPrincipal(req.Context(), &Principal{UserID: "u"})); err != nil || p.UserID != "u" {
		t.Errorf("principal without a session id: %+v, %v; want accepted", p, err)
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
		if rec := send(h, "PUT", "/api/progress/roundabouts-101", "x", map[string]string{"Origin": o}, `{}`); rec.Code != want {
			t.Errorf("Origin %q = %d, want %d", o, rec.Code, want)
		}
	}
}
