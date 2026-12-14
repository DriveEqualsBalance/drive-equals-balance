package server

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth/neonauthtest"
)

func bodyFor(rt api.Route) any {
	if rt.Method == "GET" || rt.Method == "DELETE" {
		return nil
	}
	return map[string]any{}
}

func path(rt api.Route) string {
	if rt.Example != "" {
		return rt.Example
	}
	return rt.Path
}

// Route walk over the real server: every non-public route answers 401 with no token, a garbage
// token, an expired token, a token from another Neon branch and an old session cookie; a live
// token gets past the middleware everywhere except the Cron route.
func TestRouteWalk(t *testing.T) {
	h := newHarness(t)
	routes := api.Routes(h.s)
	other := neonauthtest.NewTestIssuer(t)
	now := h.clock.Now()
	claims := neonauth.Claims{UserID: "neon-u", SessionID: "neon-s", IssuedAt: now, Expires: now.Add(time.Hour)}

	cases := map[string][]string{
		"none":         nil,
		"garbage":      {"Authorization", "Bearer not-a-real-token"},
		"expired":      {"Authorization", "Bearer " + h.iss.Sign(neonauth.Claims{UserID: "neon-u", SessionID: "neon-s", IssuedAt: now.Add(-2 * time.Hour), Expires: now.Add(-time.Hour)})},
		"other branch": {"Authorization", "Bearer " + other.Sign(claims)},
		"basic":        {"Authorization", "Basic " + h.iss.Sign(claims)},
		"old cookie":   {"Cookie", "deb_session=" + h.iss.Sign(claims)},
	}
	for _, rt := range routes {
		for name, hdr := range cases {
			r := h.do(rt.Method, path(rt), "", bodyFor(rt), hdr...)
			if rt.Access == api.Public {
				if r.Code == 401 && r.str("error") == "unauthenticated" {
					t.Errorf("public %s with %s = 401 unauthenticated", rt.Key(), name)
				}
				continue
			}
			if r.Code != 401 || r.str("error") != "unauthenticated" {
				t.Errorf("%s with %s = %d %s, want 401 unauthenticated", rt.Key(), name, r.Code, r.Body)
			}
		}
		if rt.Access == api.Cron {
			// A member token never opens a Cron route; the CRON_SECRET bearer does.
			if r := h.do(rt.Method, path(rt), h.member(fmt.Sprintf("cron-%s@example.com", strings.ToLower(rt.Method))), nil); r.Code != 401 {
				t.Errorf("%s with a member token = %d, want 401", rt.Key(), r.Code)
			}
			if r := h.do(rt.Method, path(rt), "", nil, "Authorization", "Bearer "+testCronSecret); r.Code == 401 {
				t.Errorf("%s with the cron secret = 401", rt.Key())
			}
			continue
		}
		// A live token gets past the middleware on every route (whatever the handler then says).
		live := h.member(fmt.Sprintf("live-%s-%d@example.com", strings.ToLower(rt.Method), len(rt.Path)))
		if r := h.do(rt.Method, path(rt), live, bodyFor(rt)); r.Code == 401 {
			t.Errorf("%s with a live token = 401 %s", rt.Key(), r.Body)
		}
	}

	// The token's own expiry is the only lifetime: fine at 59 minutes, gone after the hour.
	s := h.member("rider@example.com")
	h.clock.Advance(59 * time.Minute)
	h.expect(h.do("GET", "/api/content", s, nil), 200, "")
	h.clock.Advance(2 * time.Minute)
	h.expect(h.do("GET", "/api/content", s, nil), 401, "unauthenticated")
}

func TestUnknownRoutes(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	h.expect(h.do("GET", "/api/nope", "", nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/nope", s, nil), 404, "not_found")
	h.expect(h.do("GET", "/api/content/no-such-slug", s, nil), 404, "not_found")
	h.expect(h.do("GET", "/api/content/", s, nil), 404, "not_found")
}

// The password routes are gone: anonymous callers get the unknown-route 401, members 404.
func TestPasswordRoutesAreGone(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	for _, rt := range []struct{ method, path string }{
		{"GET", "/api/auth/config"}, {"POST", "/api/auth/sign-up"}, {"POST", "/api/auth/verify-email"},
		{"POST", "/api/auth/verify-email/resend"}, {"POST", "/api/auth/sign-in"}, {"POST", "/api/auth/sign-out"},
		{"POST", "/api/auth/password/forgot"}, {"POST", "/api/auth/password/reset"},
		{"POST", "/api/account/reauth"}, {"POST", "/api/account/password"},
	} {
		h.expect(h.do(rt.method, rt.path, "", map[string]any{}), 401, "unauthenticated")
		h.expect(h.do(rt.method, rt.path, s, map[string]any{}), 404, "not_found")
	}
}

func TestPathTricksOnRealServer(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	for _, c := range []struct {
		method, path, token string
		want                int
	}{
		{"POST", "/api/Auth/sign-in", "", 401},
		{"GET", "/api/auth/../content", "", 400},
		{"GET", "/api/auth/%2e%2e/content", "", 400},
		{"GET", "/api/content%2Froundabouts-101", s, 400},
		{"GET", "/api/content/roundabouts-101%2F", s, 400},
		{"GET", "/api/content/roundabouts-101/", s, 404},
		{"GET", "/api/content/roundabouts-101/", "", 401},
		{"GET", "/api//content", s, 400},
		{"POST", "/api/authx", "", 401},
	} {
		if r := h.do(c.method, c.path, c.token, nil); r.Code != c.want {
			t.Errorf("%s %s = %d, want %d", c.method, c.path, r.Code, c.want)
		}
	}
}

// GET /api/me: {user: null} signed out; the member, tiers and reauthUntil (sign-in time + 10
// minutes, while that is in the future) signed in. No cookie is ever set.
func TestMe(t *testing.T) {
	h := newHarness(t)
	r := h.do("GET", "/api/me", "", nil)
	h.expect(r, 200, "")
	if r.Body.String() != "{\"user\":null}\n" {
		t.Fatalf("signed out: %q", r.Body)
	}
	s := h.member("Rider@Example.com")
	signedIn := h.clock.Now()
	me := h.do("GET", "/api/me", s, nil)
	h.expect(me, 200, "")
	u := me.body["user"].(map[string]any)
	if u["email"] != "Rider@Example.com" || u["emailVerified"] != true || !strings.HasPrefix(u["id"].(string), "neon-") ||
		fmt.Sprint(me.body["tiers"]) != "[member]" || me.str("reauthUntil") != api.Time(signedIn.Add(10*time.Minute)) {
		t.Fatalf("me %s", me.Body)
	}
	if c := me.Header().Values("Set-Cookie"); len(c) != 0 {
		t.Errorf("/api/me set cookies %v", c)
	}
	h.clock.Advance(10*time.Minute + time.Second)
	if me := h.do("GET", "/api/me", s, nil); me.body["reauthUntil"] != nil {
		t.Fatalf("reauthUntil after the window: %s", me.Body)
	}
}

// A valid Neon token whose user has no row here yet is signed in with no data: /api/me is
// {user: null}, the catalogue is all locked with nothing completed, and deleting is a no-op.
func TestNeonUserWithNoDataYet(t *testing.T) {
	h := newHarness(t)
	s := h.token("neon-brand-new")
	me := h.do("GET", "/api/me", s, nil)
	h.expect(me, 200, "")
	if me.body["user"] != nil {
		t.Fatalf("me %s", me.Body)
	}
	list := h.do("GET", "/api/content", s, nil)
	h.expect(list, 200, "")
	for _, it := range list.body["items"].([]any) {
		if m := it.(map[string]any); m["locked"] != true || m["completed"] != false {
			t.Errorf("item %v", m)
		}
	}
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 403, "forbidden")
	h.expect(h.do("DELETE", "/api/account", s, nil), 204, "")
	if n := h.count(`SELECT COUNT(*) FROM users`); n != 0 {
		t.Errorf("%d user rows created", n)
	}
}

// DELETE /api/account needs only a valid token (no password step-up): the member's rows go,
// audit rows stay anonymised, the account-deleted email goes out, and a retry is a 204 no-op.
func TestDeleteAccountAndCascade(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")
	h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 403, "forbidden") // audits authz.denied

	h.clock.Advance(30 * time.Minute) // well past any recent-sign-in window: no step-up any more
	s = h.token(uid)
	r := h.do("DELETE", "/api/account", s, nil)
	h.expect(r, 204, "")
	if c := r.Header().Values("Set-Cookie"); len(c) != 0 {
		t.Errorf("delete set cookies %v", c)
	}
	if h.mail.Count(email, mail.KindAccountDeleted) != 1 {
		t.Errorf("account-deleted mail %+v", h.mail.All())
	}
	me := h.do("GET", "/api/me", s, nil)
	if h.expect(me, 200, ""); me.body["user"] != nil {
		t.Errorf("me after delete %s", me.Body)
	}

	// No row anywhere still references the user; audit rows are kept but anonymised.
	rows, err := h.pool.Query(`SELECT table_name FROM information_schema.tables
		WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'schema_migrations'`)
	if err != nil {
		t.Fatal(err)
	}
	var tables []string
	for rows.Next() {
		var n string
		rows.Scan(&n)
		tables = append(tables, n)
	}
	rows.Close()
	for _, tbl := range tables {
		cols, _ := h.pool.Query(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`, tbl)
		for cols.Next() {
			var c string
			cols.Scan(&c)
			if c == "user_id" || (tbl == "users" && c == "id") {
				if n := h.count(fmt.Sprintf(`SELECT COUNT(*) FROM %q WHERE %q = $1`, tbl, c), uid); n != 0 {
					t.Errorf("%s.%s still has %d rows for the deleted user", tbl, c, n)
				}
			}
		}
		cols.Close()
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'authz.denied' AND user_id IS NULL AND user_agent IS NULL`); n != 1 {
		t.Errorf("audit rows not anonymised (%d)", n)
	}

	h.expect(h.do("DELETE", "/api/account", s, nil), 204, "")
	if h.mail.Count(email, mail.KindAccountDeleted) != 1 {
		t.Error("a retried delete sent the email again")
	}
}

// DELETE /api/account/sessions only clears the old sessions table now (Neon owns sign-in
// sessions); it answers 204 and sets no cookie.
func TestRevokeAllSessions(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	uid := h.userID("rider@example.com")
	h.insertSession(uid, h.clock.Now().Add(time.Hour))
	r := h.do("DELETE", "/api/account/sessions", s, nil)
	h.expect(r, 204, "")
	if c := r.Header().Values("Set-Cookie"); len(c) != 0 {
		t.Errorf("set cookies %v", c)
	}
	if n := h.count(`SELECT COUNT(*) FROM sessions WHERE user_id = $1`, uid); n != 0 {
		t.Errorf("%d sessions left", n)
	}
}

func TestUpdateAccount(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	r := h.do("PATCH", "/api/account", s, map[string]any{"name": "  Sam Rider "})
	h.expect(r, 200, "")
	if r.body["user"].(map[string]any)["name"] != "Sam Rider" {
		t.Fatalf("%s", r.Body)
	}
	r = h.do("PATCH", "/api/account", s, map[string]any{"name": nil})
	h.expect(r, 200, "")
	if r.body["user"].(map[string]any)["name"] != nil {
		t.Fatalf("%s", r.Body)
	}
	h.expect(h.do("PATCH", "/api/account", s, map[string]any{"name": strings.Repeat("é", 81)}), 400, "invalid_request")
	h.expect(h.do("PATCH", "/api/account", s, map[string]any{"name": "bad\u0007name"}), 400, "invalid_request")
	h.expect(h.do("PATCH", "/api/account", s, map[string]any{}), 400, "invalid_request")
	// A Neon member with no data here yet has nothing to rename.
	h.expect(h.do("PATCH", "/api/account", h.token("neon-no-row"), map[string]any{"name": "Sam"}), 404, "not_found")
}

func TestTiersAndContent(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")

	list := h.do("GET", "/api/content", s, nil)
	h.expect(list, 200, "")
	items := list.body["items"].([]any)
	if len(items) != 6 {
		t.Fatalf("%d items", len(items))
	}
	for _, it := range items {
		m := it.(map[string]any)
		if _, leak := m["bodyHtml"]; leak {
			t.Error("catalogue leaks bodyHtml")
		}
		if m["locked"] != (m["requiredTier"] == "premium") {
			t.Errorf("locked flag wrong for %v", m)
		}
	}

	r := h.do("GET", "/api/content/advanced-cornering", s, nil)
	h.expect(r, 403, "forbidden")
	if r.str("requiredTier") != "premium" || strings.Contains(r.Body.String(), "limit point") {
		t.Fatalf("forbidden body %s", r.Body)
	}
	h.expect(h.do("PUT", "/api/progress/advanced-cornering", s, map[string]any{"completed": true}), 403, "forbidden")
	h.expect(h.do("PUT", "/api/progress/no-such", s, map[string]any{"completed": true}), 404, "not_found")
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{}), 400, "invalid_request")

	art := h.do("GET", "/api/content/roundabouts-101", s, nil)
	h.expect(art, 200, "")
	item := art.body["item"].(map[string]any)
	if !strings.Contains(item["bodyHtml"].(string), "<h2>") || item["media"] != nil {
		t.Fatalf("article %s", art.Body)
	}
	vid := h.do("GET", "/api/content/emergency-stop-drill", s, nil).body["item"].(map[string]any)
	if vid["bodyHtml"] != nil || fmt.Sprint(vid["media"]) != "map[available:false type:video]" {
		t.Fatalf("video %v", vid)
	}

	p := h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true})
	h.expect(p, 200, "")
	if p.str("slug") != "roundabouts-101" || p.body["completed"] != true || p.str("updatedAt") != api.Time(h.clock.Now()) {
		t.Fatalf("progress %s", p.Body)
	}
	if !strings.Contains(h.do("GET", "/api/content", s, nil).Body.String(), `"slug":"roundabouts-101","title":"Roundabouts 101","summary":"Lane choice, signalling and positioning on UK roundabouts, step by step.","kind":"article","requiredTier":"member","locked":false,"completed":true`) {
		t.Error("completed flag not reflected in the catalogue")
	}

	// Grant premium: the item opens. An expired entitlement does not count.
	uid := h.userID("rider@example.com")
	now := h.clock.Now()
	h.exec(`INSERT INTO entitlements (id, user_id, tier, source, starts_at, ends_at, created_at) VALUES ('e1', $1, 'premium', 'manual', $2, $3, $4)`, uid, now.Add(-time.Second), now.Add(-time.Millisecond), now)
	h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 403, "forbidden")
	h.exec(`INSERT INTO entitlements (id, user_id, tier, source, starts_at, created_at) VALUES ('e2', $1, 'premium', 'manual', $2, $3)`, uid, now, now)
	h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 200, "")
	h.exec(`INSERT INTO entitlements (id, user_id, tier, source, starts_at, created_at) VALUES ('e3', $1, 'premium', 'manual', $2, $3)`, uid, now.Add(time.Minute), now)

	// Drafts are invisible.
	h.exec(`UPDATE content SET published_at = NULL WHERE slug = 'slow-control'`)
	h.expect(h.do("GET", "/api/content/slow-control", s, nil), 404, "not_found")
}

// insertSession adds a row to the old sessions table (gone in Task 4), for the cleanup tests.
func (h *harness) insertSession(userID string, expires time.Time) {
	h.t.Helper()
	now := h.clock.Now()
	err := h.ent.Session.Create().SetID(newID("ses")).SetTokenHash([]byte(newID("tok"))).SetUserID(userID).
		SetCreatedAt(now).SetLastSeenAt(now).SetExpiresAt(expires).SetAbsoluteExpiresAt(expires).Exec(context.Background())
	if err != nil {
		h.t.Fatal(err)
	}
}

// quotaSend sends one account-deleted email to email through the per-address quota.
func (h *harness) quotaSend(email string) {
	h.s.sendLimited(context.Background(), email, func(*ent.Tx) (mail.Message, error) {
		return mail.AccountDeleted(email), nil
	})
}

func TestMailQuotaPerAddress(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	for i := 0; i < 10; i++ {
		h.quotaSend(email)
	}
	if n := h.mail.Count(email, mail.KindAccountDeleted); n != mailPerHour {
		t.Fatalf("%d emails sent in an hour, want %d", n, mailPerHour)
	}
	h.clock.Advance(time.Hour + time.Second)
	h.quotaSend(email)
	if n := h.mail.Count(email, mail.KindAccountDeleted); n != mailPerHour+1 {
		t.Fatalf("quota did not reset after an hour: %d", n)
	}
}

// Postgres runs READ COMMITTED, so the quota's count-then-insert is serialised with an advisory
// lock. Twenty sends at once with one slot left: exactly one goes out. Run with -race.
func TestConcurrentMailQuotaAllowsExactlyTheRest(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	for i := 0; i < mailPerHour-1; i++ {
		h.quotaSend(email)
	}
	var ready, done sync.WaitGroup
	start := make(chan struct{})
	const parallel = 20
	ready.Add(parallel)
	done.Add(parallel)
	for i := 0; i < parallel; i++ {
		go func() {
			defer done.Done()
			ready.Done()
			<-start
			h.s.sendLimited(context.Background(), email, func(*ent.Tx) (mail.Message, error) {
				return mail.AccountDeleted(email), nil
			})
		}()
	}
	ready.Wait()
	close(start)
	done.Wait()
	if n := h.mail.Count(email, mail.KindAccountDeleted); n != mailPerHour {
		t.Fatalf("%d emails sent in the hour, want exactly %d", n, mailPerHour)
	}
	if n := h.count(`SELECT COUNT(*) FROM email_sends`); n != mailPerHour {
		t.Fatalf("%d email_sends rows, want %d", n, mailPerHour)
	}
}

func TestCleanup(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	h.insertSession(h.userID("rider@example.com"), h.clock.Now().Add(time.Hour))
	h.quotaSend("rider@example.com")
	h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 403, "forbidden") // an audit row
	h.clock.Advance(400 * 24 * time.Hour)
	if err := h.s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	for _, tbl := range []string{"sessions", "email_tokens", "email_sends", "audit_log"} {
		if n := h.count(`SELECT COUNT(*) FROM ` + tbl); n != 0 {
			t.Errorf("%s: %d rows left after cleanup", tbl, n)
		}
	}
}

// The scheduled cleanup (Vercel calls GET /api/internal/cleanup hourly with the CRON_SECRET bearer)
// runs Cleanup: an expired session row is gone afterwards, a live one stays.
func TestScheduledCleanup(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	uid := h.userID("rider@example.com")
	h.insertSession(uid, h.clock.Now().Add(-time.Minute))
	h.insertSession(uid, h.clock.Now().Add(time.Hour))
	h.expect(h.do("GET", "/api/internal/cleanup", "", nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/internal/cleanup", s, nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/internal/cleanup", "", nil, "Authorization", "Bearer "+testCronSecret), 204, "")
	if n := h.count(`SELECT count(*) FROM sessions`); n != 1 {
		t.Errorf("sessions after = %d, want 1", n)
	}
	h.expect(h.do("GET", "/api/me", s, nil), 200, "")
}
