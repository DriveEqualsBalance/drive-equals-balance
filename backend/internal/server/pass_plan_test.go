package server

import (
	"strings"
	"testing"
	"time"
)

// A member's Pass Plan starts empty, is saved whole by PUT and read back by GET; another
// member never sees it.
func TestPassPlanSaveAndLoad(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")

	r := h.do("GET", "/api/pass-plan", tok, nil)
	h.expect(r, 200, "")
	if r.body["state"] != nil || r.body["updatedAt"] != nil {
		t.Fatalf("empty plan = %s, want nulls", r.Body)
	}

	state := map[string]any{"path": "first", "module": "mod2", "done": []string{"v:abc:0"}}
	r = h.do("PUT", "/api/pass-plan", tok, map[string]any{"state": state})
	h.expect(r, 200, "")
	if r.str("updatedAt") == "" {
		t.Fatalf("PUT body %s has no updatedAt", r.Body)
	}

	h.clock.Advance(time.Minute)
	state["module"] = "mod1"
	h.expect(h.do("PUT", "/api/pass-plan", tok, map[string]any{"state": state}), 200, "")

	r = h.do("GET", "/api/pass-plan", tok, nil)
	h.expect(r, 200, "")
	got, _ := r.body["state"].(map[string]any)
	if got["module"] != "mod1" || got["path"] != "first" {
		t.Fatalf("GET state = %v, want the second save", got)
	}

	other := h.member("other@example.com")
	r = h.do("GET", "/api/pass-plan", other, nil)
	h.expect(r, 200, "")
	if r.body["state"] != nil {
		t.Fatalf("other member sees %s", r.Body)
	}
}

func TestPassPlanRejectsBadState(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	for name, body := range map[string]any{
		"missing":   map[string]any{},
		"null":      map[string]any{"state": nil},
		"array":     map[string]any{"state": []int{1}},
		"string":    map[string]any{"state": "x"},
		"too large": map[string]any{"state": map[string]string{"notes": strings.Repeat("a", 33<<10)}},
	} {
		r := h.do("PUT", "/api/pass-plan", tok, body)
		if r.Code != 400 {
			t.Errorf("%s: status %d, want 400; body %s", name, r.Code, r.Body)
		}
	}
	if n := h.count(`SELECT COUNT(*) FROM pass_plans`); n != 0 {
		t.Fatalf("%d rows saved from bad requests", n)
	}
}

// Every area answered, every task done and both notes full comes to about 17 KB.
func TestPassPlanFullPlanFits(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.expect(h.do("PUT", "/api/pass-plan", tok, map[string]any{"state": map[string]string{"notes": strings.Repeat("a", 24<<10)}}), 200, "")
}

func TestPassPlanNeedsASession(t *testing.T) {
	h := newHarness(t)
	h.expect(h.do("GET", "/api/pass-plan", "", nil), 401, "unauthenticated")
	h.expect(h.do("PUT", "/api/pass-plan", "", map[string]any{"state": map[string]any{}}), 401, "unauthenticated")
}

// Deleting your account data deletes your saved Pass Plan.
func TestPassPlanDeletedWithAccountData(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	tok := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/pass-plan", tok, map[string]any{"state": map[string]any{"path": "retest"}}), 200, "")
	h.expect(h.do("DELETE", "/api/account/data", tok, nil), 204, "")
	if n := h.count(`SELECT COUNT(*) FROM pass_plans WHERE user_id = $1`, uid); n != 0 {
		t.Fatalf("%d pass plan rows after deleting account data", n)
	}
}
