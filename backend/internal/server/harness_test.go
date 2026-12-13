package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/user"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/db"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

const (
	testOrigin = "http://localhost:3000"
	// testCronSecret is the harness's CRON_SECRET, for the scheduled cleanup route.
	testCronSecret = "harness-cron-secret-0123456789"
	goodPW         = "a perfectly fine passphrase"
	otherPW        = "another perfectly fine passphrase"
)

type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

type harness struct {
	t     *testing.T
	s     *Server
	h     http.Handler
	ent   *ent.Client
	pool  *sql.DB // the same connection pool, for raw reads in assertions
	mail  *mail.Memory
	clock *clock
	ip    string // RemoteAddr host for the next requests
}

// newHarness builds a real server on its own Postgres database (a copy of the migrated template),
// with fast argon2 parameters, no per-minute request limit, an in-memory mailer and a fake clock.
func newHarness(t *testing.T, mutate ...func(*config.Config)) *harness {
	t.Helper()
	cfg, err := config.Load(func(string) string { return "" })
	if err != nil {
		t.Fatal(err)
	}
	cfg.Argon2 = auth.Params{Memory: 64, Time: 1, Threads: 1}
	cfg.RateLimitPerMinute = 0
	cfg.TrustProxy = false
	cfg.CronSecret = testCronSecret
	for _, m := range mutate {
		m(&cfg)
	}
	client, conn, err := db.Open(context.Background(), newTestDB(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { client.Close() }) // registered after the drop, so it runs first
	clk := &clock{t: time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)}
	mem := &mail.Memory{}
	s := New(Options{Config: cfg, Client: client, Mailer: mem, Now: clk.Now})
	if err := s.Seed(context.Background()); err != nil {
		t.Fatal(err)
	}
	return &harness{t: t, s: s, h: s.Handler(), ent: client, pool: conn, mail: mem, clock: clk, ip: "192.0.2.10"}
}

type resp struct {
	*httptest.ResponseRecorder
	body map[string]any
}

func (r resp) str(key string) string {
	v, _ := r.body[key].(string)
	return v
}

// cookie returns the Set-Cookie value for name ("" if absent) and whether it was set at all.
func (r resp) cookie(name string) (*http.Cookie, bool) {
	for _, c := range (&http.Response{Header: r.Header()}).Cookies() {
		if c.Name == name {
			return c, true
		}
	}
	return nil, false
}

// do sends a request through the full middleware. body is JSON-encoded if not nil.
func (h *harness) do(method, path, session string, body any, hdr ...string) resp {
	h.t.Helper()
	return h.doFrom(h.ip, method, path, session, body, hdr...)
}

// doFrom is do from a given client IP. It reads no mutable harness state and never fails the
// test, so goroutines can call it concurrently.
func (h *harness) doFrom(ip, method, path, session string, body any, hdr ...string) resp {
	var rdr *strings.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rdr = strings.NewReader(string(b))
	} else {
		rdr = strings.NewReader("")
	}
	req := httptest.NewRequest(method, "http://localhost:8080"+path, rdr)
	req.RemoteAddr = ip + ":40000"
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if method != "GET" {
		req.Header.Set("Origin", testOrigin)
	}
	for i := 0; i+1 < len(hdr); i += 2 {
		req.Header.Set(hdr[i], hdr[i+1])
	}
	if session != "" {
		req.Header.Set("Cookie", h.s.cookies.Name+"="+session)
	}
	rec := httptest.NewRecorder()
	h.h.ServeHTTP(rec, req)
	out := resp{ResponseRecorder: rec, body: map[string]any{}}
	_ = json.Unmarshal(rec.Body.Bytes(), &out.body)
	return out
}

func (h *harness) expect(r resp, status int, errCode string) {
	h.t.Helper()
	if r.Code != status {
		h.t.Fatalf("status %d, want %d; body %s", r.Code, status, r.Body)
	}
	if errCode != "" && r.str("error") != errCode {
		h.t.Fatalf("error %q, want %q; body %s", r.str("error"), errCode, r.Body)
	}
}

// session returns the session token set by r (fails if none).
func (h *harness) session(r resp) string {
	h.t.Helper()
	c, ok := r.cookie(h.s.cookies.Name)
	if !ok || c.Value == "" {
		h.t.Fatalf("no session cookie set; headers %v", r.Header())
	}
	return c.Value
}

func (h *harness) lastCode(email string) string {
	h.t.Helper()
	m, ok := h.mail.Last(email, mail.KindVerifyCode)
	if !ok {
		h.t.Fatalf("no verify code sent to %s; mail: %+v", email, h.mail.All())
	}
	return m.Code
}

func (h *harness) lastResetToken(email string) string {
	h.t.Helper()
	m, ok := h.mail.Last(email, mail.KindResetLink)
	if !ok {
		h.t.Fatalf("no reset link sent to %s", email)
	}
	prefix := testOrigin + "/reset-password/#token="
	if !strings.HasPrefix(m.Link, prefix) {
		h.t.Fatalf("reset link %q does not start with %q", m.Link, prefix)
	}
	return strings.TrimPrefix(m.Link, prefix)
}

// signUp creates and verifies an account, returning its session token.
func (h *harness) signUp(email string) string {
	h.t.Helper()
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": email, "password": goodPW}), 202, "")
	r := h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": h.lastCode(email)})
	h.expect(r, 200, "")
	return h.session(r)
}

func (h *harness) signIn(email, pw string) resp {
	h.t.Helper()
	return h.do("POST", "/api/auth/sign-in", "", map[string]any{"email": email, "password": pw})
}

// count runs a COUNT query (Postgres SQL, $n placeholders) and returns the number.
func (h *harness) count(query string, args ...any) int {
	h.t.Helper()
	var n int
	if err := h.pool.QueryRow(query, args...).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

// exec runs a statement (Postgres SQL, $n placeholders) to set up a test, failing the test on error.
func (h *harness) exec(query string, args ...any) {
	h.t.Helper()
	if _, err := h.pool.Exec(query, args...); err != nil {
		h.t.Fatal(err)
	}
}

func (h *harness) userID(email string) string {
	h.t.Helper()
	id, err := h.ent.User.Query().Where(user.EmailNorm(strings.ToLower(email))).OnlyID(context.Background())
	if err != nil {
		h.t.Fatal(err)
	}
	return id
}

var _ = api.NavHintCookie
