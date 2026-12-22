package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"github.com/google/uuid"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/db"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth/neonauthtest"
)

const (
	testOrigin = "http://localhost:3000"
	// testCronSecret is the harness's CRON_SECRET, for the scheduled cleanup route.
	testCronSecret = "harness-cron-secret-0123456789"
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
	iss   *neonauthtest.TestIssuer // the fake Neon Auth branch the server trusts
	neon  *neonauthtest.FakeAPI    // the fake Neon management API (deletes neon_auth users)
	ip    string                   // RemoteAddr host for the next requests
}

// newHarness builds a real server on its own Postgres database (a copy of the migrated template),
// trusting a fake Neon Auth branch, with an in-memory mailer, a fake clock and a fake Neon API
// whose user delete removes the user (and, by cascade, their sessions) from the neon_auth
// stand-in. A mutate that clears NeonAPIKey or NeonProjectID leaves the server without it.
func newHarness(t *testing.T, mutate ...func(*config.Config)) *harness {
	t.Helper()
	iss := neonauthtest.NewTestIssuer(t)
	neon := neonauthtest.NewFakeAPI(t)
	cfg, err := config.Load(func(k string) string {
		if k == "NEON_AUTH_BASE_URL" {
			return iss.URL()
		}
		return ""
	})
	if err != nil {
		t.Fatal(err)
	}
	cfg.TrustProxy = false
	cfg.CronSecret = testCronSecret
	cfg.NeonAPIURL, cfg.NeonAPIKey, cfg.NeonProjectID = neon.URL(), neon.Key, neon.Project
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
	var admin *neonauth.Admin
	if cfg.NeonAdminConfigured() {
		// The Auth URL here is the issuer's (127.0.0.1), so the admin gets the fake's ep-… URL.
		admin = newAdmin(cfg, neon.AuthBaseURL())
	}
	neon.OnDelete(func(id string) bool {
		res, err := conn.Exec(`DELETE FROM neon_auth."user" WHERE id = $1`, id)
		if err != nil {
			t.Errorf("fake Neon delete: %v", err)
			return false
		}
		n, _ := res.RowsAffected()
		return n > 0
	})
	s := New(Options{Config: cfg, Client: client, Mailer: mem, Now: clk.Now, NeonAdmin: admin})
	if err := s.Seed(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SeedQuiz(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SeedTheory(context.Background()); err != nil {
		t.Fatal(err)
	}
	return &harness{t: t, s: s, h: s.Handler(), ent: client, pool: conn, mail: mem, clock: clk, iss: iss, neon: neon, ip: "192.0.2.10"}
}

type resp struct {
	*httptest.ResponseRecorder
	body map[string]any
}

func (r resp) str(key string) string {
	v, _ := r.body[key].(string)
	return v
}

// do sends a request through the full middleware with token (a Neon JWT; "" for none) as
// "Authorization: Bearer". body is JSON-encoded if not nil. hdr pairs are set last, so they can
// replace the Authorization header.
func (h *harness) do(method, path, token string, body any, hdr ...string) resp {
	h.t.Helper()
	return h.doFrom(h.ip, method, path, token, body, hdr...)
}

// doFrom is do from a given client IP. It reads no mutable harness state and never fails the
// test, so goroutines can call it concurrently.
func (h *harness) doFrom(ip, method, path, token string, body any, hdr ...string) resp {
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
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(hdr); i += 2 {
		req.Header.Set(hdr[i], hdr[i+1])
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

// token signs a Neon Auth token for userID, issued now (the harness clock), valid for an hour.
// Like a real Neon token it carries no sid or jti.
func (h *harness) token(userID string) string {
	now := h.clock.Now()
	return h.iss.Sign(neonauth.Claims{UserID: userID, IssuedAt: now, Expires: now.Add(time.Hour)})
}

// neonUser inserts a verified user into the neon_auth stand-in (as Neon Auth would on sign-up),
// signed in now (a neon_auth.session row), and returns its id. No member row: ensureMember makes
// that on the first verified request.
func (h *harness) neonUser(t *testing.T, email string) string {
	t.Helper()
	id := newUUID()
	if _, err := h.pool.Exec(`INSERT INTO neon_auth."user" (id, email, "emailVerified", "createdAt") VALUES ($1, $2, true, $3)`,
		id, email, h.clock.Now()); err != nil {
		t.Fatal(err)
	}
	h.signIn(t, id)
	return id
}

// newUUID is a random uuid string: Neon's user and session ids are uuid.
func newUUID() string { return uuid.NewString() }

// signIn adds a Neon Auth session for the user, created now (the harness clock).
func (h *harness) signIn(t *testing.T, userID string) {
	t.Helper()
	if _, err := h.pool.Exec(`INSERT INTO neon_auth.session (id, "userId", "createdAt") VALUES ($1, $2, $3)`,
		newUUID(), userID, h.clock.Now()); err != nil {
		t.Fatal(err)
	}
}

// member signs up a new Neon user with email and returns a token for it.
func (h *harness) member(email string) string {
	h.t.Helper()
	return h.token(h.neonUser(h.t, email))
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

// userID is the Neon user id for email (from the neon_auth stand-in).
func (h *harness) userID(email string) string {
	h.t.Helper()
	var id string
	if err := h.pool.QueryRow(`SELECT id FROM neon_auth."user" WHERE email = $1`, email).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id
}
