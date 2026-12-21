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
	"github.com/google/uuid"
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
		if api.SignedWebhooks[rt.Key()] {
			continue // authenticated by Neon's signature, not a token (webhook_test.go)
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

// The password routes, and the name and sign-out-everywhere routes (Neon owns both now), are gone: anonymous callers get the unknown-route 401, members 404.
func TestPasswordRoutesAreGone(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	for _, rt := range []struct{ method, path string }{
		{"GET", "/api/auth/config"}, {"POST", "/api/auth/sign-up"}, {"POST", "/api/auth/verify-email"},
		{"POST", "/api/auth/verify-email/resend"}, {"POST", "/api/auth/sign-in"}, {"POST", "/api/auth/sign-out"},
		{"POST", "/api/auth/password/forgot"}, {"POST", "/api/auth/password/reset"},
		{"POST", "/api/account/reauth"}, {"POST", "/api/account/password"},
		{"PATCH", "/api/account"}, {"DELETE", "/api/account/sessions"}, {"DELETE", "/api/account"},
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

// GET /api/me: {user: null} signed out; the member and tiers signed in. reauthUntil stays null:
// a Neon JWT's iat is when it was minted (refreshes re-mint it), not when the member signed in,
// so it can't vouch for a recent sign-in. No cookie is ever set.
func TestMe(t *testing.T) {
	h := newHarness(t)
	r := h.do("GET", "/api/me", "", nil)
	h.expect(r, 200, "")
	if r.Body.String() != "{\"user\":null}\n" {
		t.Fatalf("signed out: %q", r.Body)
	}
	uid := h.neonUser(t, "Rider@Example.com")
	h.exec(`UPDATE neon_auth."user" SET name = 'Sam Rider' WHERE id = $1`, uid)
	s := h.token(uid)
	me := h.do("GET", "/api/me", s, nil)
	h.expect(me, 200, "")
	u := me.body["user"].(map[string]any)
	if u["email"] != "Rider@Example.com" || u["emailVerified"] != true || uuid.Validate(u["id"].(string)) != nil ||
		u["name"] != "Sam Rider" || u["alpha"] != false || u["createdAt"] != api.Time(h.clock.Now()) || fmt.Sprint(me.body["tiers"]) != "[member]" {
		t.Fatalf("me %s", me.Body)
	}
	if c := me.Header().Values("Set-Cookie"); len(c) != 0 {
		t.Errorf("/api/me set cookies %v", c)
	}
	if v, present := me.body["reauthUntil"]; !present || v != nil {
		t.Fatalf("reauthUntil = %v (present %v), want null", v, present)
	}
}

// GET /api/me: user.alpha is true only when the Neon Auth role includes alpha. Better Auth keeps
// several roles comma-separated; any spacing or case. The role is a display label: nothing else
// reads it.
func TestMeAlpha(t *testing.T) {
	h := newHarness(t)
	for _, c := range []struct {
		role any
		want bool
	}{
		{nil, false},
		{"user", false},
		{"admin", false},
		{"alphabet", false},
		{"alpha", true},
		{"user, Alpha", true},
		{"admin,alpha", true},
	} {
		uid := h.neonUser(t, fmt.Sprintf("rider-%v@example.com", c.role))
		h.exec(`UPDATE neon_auth."user" SET role = $2 WHERE id = $1`, uid, c.role)
		me := h.do("GET", "/api/me", h.token(uid), nil)
		h.expect(me, 200, "")
		if got := me.body["user"].(map[string]any)["alpha"]; got != c.want {
			t.Errorf("role %v: alpha = %v, want %v", c.role, got, c.want)
		}
	}
}

// A valid Neon token whose user has no data here yet: the first Session request makes the member
// (entitlement and signed_up audit included), so the member tier opens at once. /api/me does the
// same, but only for a user that exists in neon_auth."user"; otherwise it is {user: null}.
func TestFirstRequestMakesTheMember(t *testing.T) {
	h := newHarness(t)

	// Not in neon_auth (deleted there, say): /api/me is null and creates nothing.
	ghost := h.token("00000000-0000-4000-8000-0000000000cc")
	me := h.do("GET", "/api/me", ghost, nil)
	h.expect(me, 200, "")
	if me.body["user"] != nil {
		t.Fatalf("me %s", me.Body)
	}
	if n := h.count(`SELECT COUNT(*) FROM member`); n != 0 {
		t.Fatalf("/api/me made %d member rows for a user not in neon_auth", n)
	}

	// A new Neon user: the first catalogue request makes the member.
	id := h.neonUser(t, "new@example.com")
	s := h.token(id)
	list := h.do("GET", "/api/content", s, nil)
	h.expect(list, 200, "")
	for _, it := range list.body["items"].([]any) {
		if m := it.(map[string]any); m["locked"] != (m["requiredTier"] == "premium") || m["completed"] != false {
			t.Errorf("item %v", m)
		}
	}
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")
	if m, e, a := h.memberCounts(id); m != 1 || e != 1 || a != 1 {
		t.Fatalf("member %d, entitlement %d, signed_up %d; want 1, 1, 1", m, e, a)
	}

	// /api/me for another new user makes the member too, with the member tier.
	id2 := h.neonUser(t, "other@example.com")
	me = h.do("GET", "/api/me", h.token(id2), nil)
	h.expect(me, 200, "")
	if fmt.Sprint(me.body["tiers"]) != "[member]" {
		t.Fatalf("me %s", me.Body)
	}
	if m, e, a := h.memberCounts(id2); m != 1 || e != 1 || a != 1 {
		t.Fatalf("via /api/me: member %d, entitlement %d, signed_up %d; want 1, 1, 1", m, e, a)
	}

	// Deleting with no data here makes no member on the way; it still deletes the Neon user (the
	// account), so the account-deleted email goes out.
	id3 := h.neonUser(t, "never@example.com")
	h.expect(h.do("DELETE", "/api/account/data", h.token(id3), nil), 204, "")
	if m, e, a := h.memberCounts(id3); m+e+a != 0 {
		t.Fatalf("delete made member %d, entitlement %d, signed_up %d", m, e, a)
	}
	if n := h.count(`SELECT COUNT(*) FROM neon_auth."user" WHERE id = $1`, id3); n != 0 {
		t.Error("the Neon user is still there")
	}
	if h.mail.Count("never@example.com", mail.KindAccountDeleted) != 1 {
		t.Error("account-deleted email not sent once")
	}
}

// DELETE /api/account/data, signed in within 10 minutes: the member's rows go, audit rows stay
// anonymised, the Neon user is deleted through Neon's API, and the account-deleted email goes out.
// The member's token then counts as no identity.
func TestDeleteAccountData(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")
	h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 403, "forbidden") // audits authz.denied
	h.quotaSend(email)                                                                 // a mail-quota row for the address

	h.clock.Advance(9 * time.Minute) // still within the recent sign-in window
	s = h.token(uid)
	r := h.do("DELETE", "/api/account/data", s, nil)
	h.expect(r, 204, "")
	if c := r.Header().Values("Set-Cookie"); len(c) != 0 {
		t.Errorf("delete set cookies %v", c)
	}
	if h.mail.Count(email, mail.KindAccountDeleted) != 2 { // the quotaSend one and this
		t.Errorf("account-deleted mail %+v", h.mail.All())
	}
	if d := h.neon.Deletes(); len(d) != 1 || d[0] != uid {
		t.Errorf("Neon deletes %v, want [%s]", d, uid)
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'account.deleted' AND user_id IS NULL`); n != 1 {
		t.Errorf("%d account.deleted audit rows, want 1", n)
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
			if c == "user_id" || (tbl == "member" && c == "id") {
				if n := h.count(fmt.Sprintf(`SELECT COUNT(*) FROM %q WHERE %q = $1`, tbl, c), uid); n != 0 {
					t.Errorf("%s.%s still has %d rows for the deleted user", tbl, c, n)
				}
			}
		}
		cols.Close()
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event IN ('authz.denied', 'signed_up') AND user_id IS NULL AND user_agent IS NULL`); n != 2 {
		t.Errorf("audit rows not anonymised (%d of 2)", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM email_sends`); n != 0 {
		t.Errorf("%d mail-quota rows left for the deleted address", n)
	}

	// The token is still valid, but its user is gone: a repeat is the "already deleted" 204 that
	// calls Neon and sends nothing, and /api/me is {user: null} and makes nothing.
	before := len(h.mail.All())
	h.expect(h.do("DELETE", "/api/account/data", s, nil), 204, "")
	if after := len(h.mail.All()); after != before {
		t.Errorf("a repeated delete sent %d more emails", after-before)
	}
	if len(h.neon.Deletes()) != 1 {
		t.Error("a repeated delete called Neon again")
	}
	me := h.do("GET", "/api/me", s, nil)
	if h.expect(me, 200, ""); me.body["user"] != nil {
		t.Errorf("me after delete %s", me.Body)
	}
	if n := h.count(`SELECT COUNT(*) FROM member WHERE id = $1`, uid); n != 0 {
		t.Errorf("/api/me after the Neon delete made a member row")
	}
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

// insertWebhookEvent records a seen Neon webhook event id, received at.
func (h *harness) insertWebhookEvent(id string, at time.Time) {
	h.t.Helper()
	if err := h.ent.WebhookEvent.Create().SetID(id).SetReceivedAt(at).Exec(context.Background()); err != nil {
		h.t.Fatal(err)
	}
}

func TestCleanup(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	h.quotaSend("rider@example.com")
	h.insertWebhookEvent("evt-old", h.clock.Now())
	h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 403, "forbidden") // audit rows
	h.clock.Advance(400 * 24 * time.Hour)
	if err := h.s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	for _, tbl := range []string{"email_sends", "audit_log", "webhook_event"} {
		if n := h.count(`SELECT COUNT(*) FROM ` + tbl); n != 0 {
			t.Errorf("%s: %d rows left after cleanup", tbl, n)
		}
	}
	// Members, entitlements and progress are not Cleanup's to delete.
	if n := h.count(`SELECT COUNT(*) FROM member`); n != 1 {
		t.Errorf("%d member rows after cleanup, want 1", n)
	}
}

// The scheduled cleanup (Vercel calls GET /api/internal/cleanup hourly with the CRON_SECRET bearer)
// runs Cleanup: a webhook event id seen over 24 hours ago is gone afterwards, a recent one stays.
func TestScheduledCleanup(t *testing.T) {
	h := newHarness(t)
	s := h.member("rider@example.com")
	h.insertWebhookEvent("evt-old", h.clock.Now().Add(-25*time.Hour))
	h.insertWebhookEvent("evt-new", h.clock.Now().Add(-time.Hour))
	h.expect(h.do("GET", "/api/internal/cleanup", "", nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/internal/cleanup", s, nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/internal/cleanup", "", nil, "Authorization", "Bearer "+testCronSecret), 204, "")
	if n := h.count(`SELECT count(*) FROM webhook_event WHERE id = 'evt-new'`); n != 1 || h.count(`SELECT count(*) FROM webhook_event`) != 1 {
		t.Errorf("webhook_event after cleanup: want only evt-new")
	}
	h.expect(h.do("GET", "/api/me", s, nil), 200, "")
}

// Cleanup deletes the data of members whose Neon user is gone (deleted in Neon without our
// DELETE /api/account/data, say): progress, entitlements and the member row go, audit rows stay
// anonymised. A member made in the last hour is left alone, so a brand-new sign-up never races it,
// and members whose Neon user exists are untouched.
func TestCleanupOrphans(t *testing.T) {
	h := newHarness(t)
	ids := map[string]string{}
	active := func(who string) {
		email := who + "@example.com"
		s := h.member(email)
		ids[who] = h.userID(email)
		h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")
		h.expect(h.do("GET", "/api/content/advanced-cornering", s, nil), 403, "forbidden") // audit row
	}
	active("kept")
	active("orphan")
	h.clock.Advance(2 * time.Hour)
	active("young") // a member made two hours after the others
	h.clock.Advance(30 * time.Minute)
	for _, who := range []string{"orphan", "young"} {
		h.exec(`DELETE FROM neon_auth."user" WHERE id = $1`, ids[who])
	}
	if err := h.s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	counts := func(id string) (m, e, p, a int) {
		return h.count(`SELECT COUNT(*) FROM member WHERE id = $1`, id),
			h.count(`SELECT COUNT(*) FROM entitlements WHERE user_id = $1`, id),
			h.count(`SELECT COUNT(*) FROM progress WHERE user_id = $1`, id),
			h.count(`SELECT COUNT(*) FROM audit_log WHERE user_id = $1`, id)
	}
	if m, e, p, a := counts(ids["orphan"]); m+e+p+a != 0 {
		t.Errorf("orphan: member %d, entitlements %d, progress %d, audit %d; want none", m, e, p, a)
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE user_id IS NULL AND user_agent IS NULL AND event IN ('signed_up', 'authz.denied')`); n != 2 {
		t.Errorf("orphan's audit rows: %d anonymised, want 2 (kept, not deleted)", n)
	}
	if m, e, p, a := counts(ids["kept"]); m != 1 || e != 1 || p != 1 || a != 2 {
		t.Errorf("kept: member %d, entitlements %d, progress %d, audit %d; want 1, 1, 1, 2", m, e, p, a)
	}
	if m, e, p, a := counts(ids["young"]); m != 1 || e != 1 || p != 1 || a != 2 {
		t.Errorf("young orphan (member 30 minutes old) was touched: member %d, entitlements %d, progress %d", m, e, p)
	}
	// An hour on, the young orphan goes too.
	h.clock.Advance(time.Hour)
	if err := h.s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	if m, e, p, a := counts(ids["young"]); m+e+p+a != 0 {
		t.Errorf("young orphan after an hour: member %d, entitlements %d, progress %d, audit %d", m, e, p, a)
	}
}

// The orphan step has a safety valve: if neon_auth."user" is empty (a wrong branch or a broken
// read), or more than 20% of members (and more than 5) would go, Cleanup deletes no member data,
// logs a warning and still does the rest of its work.
func TestCleanupOrphansSafetyValve(t *testing.T) {
	setup := func(t *testing.T, n int) (*harness, []string) {
		h := newHarness(t)
		var ids []string
		for i := 0; i < n; i++ {
			email := fmt.Sprintf("m%d@example.com", i)
			h.expect(h.do("PUT", "/api/progress/roundabouts-101", h.member(email), map[string]any{"completed": true}), 200, "")
			ids = append(ids, h.userID(email))
		}
		h.clock.Advance(2 * time.Hour)
		return h, ids
	}
	t.Run("empty neon_auth", func(t *testing.T) {
		h, _ := setup(t, 2)
		h.insertWebhookEvent("evt-old", h.clock.Now().Add(-25*time.Hour))
		h.exec(`DELETE FROM neon_auth."user"`)
		logs := captureLog(t)
		if err := h.s.Cleanup(context.Background()); err != nil {
			t.Fatal(err)
		}
		if n := h.count(`SELECT COUNT(*) FROM member`); n != 2 {
			t.Errorf("%d members left, want 2 (nothing deleted)", n)
		}
		if !strings.Contains(logs.String(), "warning") {
			t.Errorf("no warning logged: %q", logs)
		}
		if n := h.count(`SELECT COUNT(*) FROM webhook_event`); n != 0 {
			t.Error("the rest of Cleanup did not run")
		}
	})
	t.Run("too many orphans", func(t *testing.T) {
		h, ids := setup(t, 10)
		for _, id := range ids[:6] { // 6 of 10: over 5 and over 20%
			h.exec(`DELETE FROM neon_auth."user" WHERE id = $1`, id)
		}
		logs := captureLog(t)
		if err := h.s.Cleanup(context.Background()); err != nil {
			t.Fatal(err)
		}
		if n := h.count(`SELECT COUNT(*) FROM member`); n != 10 {
			t.Errorf("%d members left, want 10 (nothing deleted)", n)
		}
		if !strings.Contains(logs.String(), "warning") {
			t.Errorf("no warning logged: %q", logs)
		}
		// Five of ten is within the minimum: they go.
		h.exec(`INSERT INTO neon_auth."user" (id, email, "emailVerified") VALUES ($1, 'back@example.com', true)`, ids[0])
		if err := h.s.Cleanup(context.Background()); err != nil {
			t.Fatal(err)
		}
		if n := h.count(`SELECT COUNT(*) FROM member`); n != 5 {
			t.Errorf("%d members left, want 5", n)
		}
	})
}
