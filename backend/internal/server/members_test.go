package server

import (
	"context"
	"encoding/base64"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
)

// memberCounts returns the member rows, signup entitlements and signed_up audit rows for id.
func (h *harness) memberCounts(id string) (members, ents, audits int) {
	h.t.Helper()
	return h.count(`SELECT COUNT(*) FROM member WHERE id = $1`, id),
		h.count(`SELECT COUNT(*) FROM entitlements WHERE user_id = $1 AND tier = 'member' AND source = 'signup'`, id),
		h.count(`SELECT COUNT(*) FROM audit_log WHERE user_id = $1 AND event = 'signed_up'`, id)
}

// ensureMember is idempotent: the second call for the same Neon user id changes nothing.
func TestEnsureMemberOnce(t *testing.T) {
	h := newHarness(t)
	id := h.neonUser(t, "rider@example.com")
	for i := 0; i < 2; i++ {
		if err := h.s.ensureMember(context.Background(), id); err != nil {
			t.Fatalf("ensureMember #%d: %v", i+1, err)
		}
	}
	if m, e, a := h.memberCounts(id); m != 1 || e != 1 || a != 1 {
		t.Fatalf("member %d, entitlement %d, signed_up %d; want 1, 1, 1", m, e, a)
	}
}

// A new member's first requests arriving at once (page render and progress PUT) create one
// member row, one entitlement and one signed_up audit row (Review Focus 3). Run with -race.
func TestEnsureMemberConcurrent(t *testing.T) {
	h := newHarness(t)
	id := h.neonUser(t, "rider@example.com")
	const parallel = 20
	var ready, done sync.WaitGroup
	start := make(chan struct{})
	errs := make(chan error, parallel)
	ready.Add(parallel)
	done.Add(parallel)
	for i := 0; i < parallel; i++ {
		go func() {
			defer done.Done()
			ready.Done()
			<-start
			errs <- h.s.ensureMember(context.Background(), id)
		}()
	}
	ready.Wait()
	close(start)
	done.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	if m, e, a := h.memberCounts(id); m != 1 || e != 1 || a != 1 {
		t.Fatalf("member %d, entitlement %d, signed_up %d; want 1, 1, 1", m, e, a)
	}

	// The same through the API: twenty first requests at once for another new member.
	id2 := h.neonUser(t, "second@example.com")
	tok := h.token(id2)
	var wg sync.WaitGroup
	codes := make(chan int, parallel)
	for i := 0; i < parallel; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if i%2 == 0 {
				codes <- h.doFrom(h.ip, "GET", "/api/content", tok, nil).Code
			} else {
				codes <- h.doFrom(h.ip, "PUT", "/api/progress/roundabouts-101", tok, map[string]any{"completed": true}).Code
			}
		}(i)
	}
	wg.Wait()
	close(codes)
	for c := range codes {
		if c != 200 {
			t.Errorf("concurrent first request = %d, want 200", c)
		}
	}
	if m, e, a := h.memberCounts(id2); m != 1 || e != 1 || a != 1 {
		t.Fatalf("via API: member %d, entitlement %d, signed_up %d; want 1, 1, 1", m, e, a)
	}
}

// neonUser reads Neon Auth's user table; an unknown id is (nil, nil).
func TestNeonUserLookup(t *testing.T) {
	h := newHarness(t)
	id := h.neonUser(t, "Rider@Example.com")
	h.exec(`UPDATE neon_auth."user" SET name = 'Sam Rider' WHERE id = $1`, id)
	u, err := h.s.neonUser(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	if u == nil || u.ID != id || u.Email != "Rider@Example.com" || u.Name == nil || *u.Name != "Sam Rider" || !u.EmailVerified {
		t.Fatalf("neonUser = %+v", u)
	}
	if u, err := h.s.neonUser(context.Background(), "00000000-0000-4000-8000-0000000000aa"); u != nil || err != nil {
		t.Fatalf("unknown id = %+v, %v; want nil, nil", u, err)
	}
	// No name is a nil Name, not "".
	id2 := h.neonUser(t, "noname@example.com")
	if u, err := h.s.neonUser(context.Background(), id2); err != nil || u == nil || u.Name != nil {
		t.Fatalf("no name = %+v, %v", u, err)
	}
}

// A token that is still valid after the Neon user is gone (deleted from Neon after DELETE
// /api/account/data), or for a user who was never in neon_auth, gets 401 on session routes and
// re-creates nothing: no member, entitlement, audit or progress row.
func TestSessionRoutesNeedANeonUser(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")
	h.expect(h.do("DELETE", "/api/account/data", s, nil), 204, "")
	h.exec(`DELETE FROM neon_auth."user" WHERE id = $1`, uid)

	ghost := h.token("00000000-0000-4000-8000-0000000000bb")
	for name, c := range map[string]struct{ id, tok string }{"deleted": {uid, s}, "never existed": {"00000000-0000-4000-8000-0000000000bb", ghost}} {
		h.expect(h.do("GET", "/api/content", c.tok, nil), 401, "unauthenticated")
		h.expect(h.do("PUT", "/api/progress/roundabouts-101", c.tok, map[string]any{"completed": true}), 401, "unauthenticated")
		if m, e, a := h.memberCounts(c.id); m+e+a != 0 {
			t.Errorf("%s: member %d, entitlement %d, signed_up %d; want none", name, m, e, a)
		}
		if n := h.count(`SELECT COUNT(*) FROM progress WHERE user_id = $1`, c.id); n != 0 {
			t.Errorf("%s: %d progress rows", name, n)
		}
		if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE user_id = $1`, c.id); n != 0 {
			t.Errorf("%s: %d audit rows", name, n)
		}
	}
}

// A real Neon JWT has no sid and no jti (spike, Answers 1). A member signed in with such a token
// sees /api/me, reads content and saves progress (final review C1).
func TestNeonTokenWithoutSessionID(t *testing.T) {
	h := newHarness(t)
	id := h.neonUser(t, "rider@example.com")
	now := h.clock.Now()
	tok := h.iss.Sign(neonauth.Claims{UserID: id, IssuedAt: now, Expires: now.Add(time.Hour)})
	claims := strings.Split(tok, ".")[1]
	raw, err := base64.RawURLEncoding.DecodeString(claims)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), `"sid"`) || strings.Contains(string(raw), `"jti"`) {
		t.Fatalf("test token carries a session id: %s", raw)
	}
	me := h.do("GET", "/api/me", tok, nil)
	h.expect(me, 200, "")
	if u, _ := me.body["user"].(map[string]any); u == nil || u["id"] != id {
		t.Fatalf("/api/me user = %v, want %s", me.body["user"], id)
	}
	h.expect(h.do("GET", "/api/content", tok, nil), 200, "")
	h.expect(h.do("GET", "/api/content/roundabouts-101", tok, nil), 200, "")
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", tok, map[string]any{"completed": true}), 200, "")
}

// Neon's ids are uuid. A token whose sub is not one (another issuer's, a bug) is a user that does
// not exist: the signed-out answers, never a 500, and nothing is created.
func TestTokenSubNotAUUIDIsNoUser(t *testing.T) {
	h := newHarness(t)
	tok := h.token("not-a-uuid")
	me := h.do("GET", "/api/me", tok, nil)
	h.expect(me, 200, "")
	if me.body["user"] != nil {
		t.Fatalf("me %s", me.Body)
	}
	h.expect(h.do("GET", "/api/content", tok, nil), 401, "unauthenticated")
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", tok, map[string]any{"completed": true}), 401, "unauthenticated")
	h.expect(h.do("DELETE", "/api/account/data", tok, nil), 204, "") // already gone: idempotent
	if n := h.count(`SELECT COUNT(*) FROM member`); n != 0 {
		t.Fatalf("%d member rows for a non-uuid sub", n)
	}
	if u, err := h.s.neonUser(context.Background(), "not-a-uuid"); u != nil || err != nil {
		t.Fatalf("neonUser = %v, %v; want nil, nil", u, err)
	}
	if ok, err := h.s.signedInRecently(context.Background(), "not-a-uuid"); ok || err != nil {
		t.Fatalf("signedInRecently = %v, %v; want false, nil", ok, err)
	}
}
