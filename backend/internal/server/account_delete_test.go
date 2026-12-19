package server

import (
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

// dataCounts is the member's progress, entitlement and member rows here.
func (h *harness) dataCounts(uid string) (progress, entitlements, members int) {
	h.t.Helper()
	return h.count(`SELECT COUNT(*) FROM progress WHERE user_id = $1`, uid),
		h.count(`SELECT COUNT(*) FROM entitlements WHERE user_id = $1`, uid),
		h.count(`SELECT COUNT(*) FROM member WHERE id = $1`, uid)
}

// A member whose newest Neon session is more than 10 minutes old must sign in again: 409
// {"reason":"reauth"}, and nothing is deleted here or in Neon. A fresh sign-in lets it through.
func TestDeleteAccountNeedsRecentSignIn(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	h.clock.Advance(10*time.Minute + time.Second)
	r := h.do("DELETE", "/api/account/data", h.token(uid), nil)
	h.expect(r, http.StatusConflict, "")
	if r.str("reason") != "reauth" {
		t.Fatalf("body %s, want reason reauth", r.Body)
	}
	if p, e, m := h.dataCounts(uid); p != 1 || e != 1 || m != 1 {
		t.Errorf("rows after 409: progress %d, entitlement %d, member %d", p, e, m)
	}
	if len(h.neon.Deletes()) != 0 || h.mail.Count(email, mail.KindAccountDeleted) != 0 {
		t.Error("409 reached Neon or sent the email")
	}

	// No session at all is the same.
	h.exec(`DELETE FROM neon_auth.session WHERE "userId" = $1`, uid)
	h.expect(h.do("DELETE", "/api/account/data", h.token(uid), nil), http.StatusConflict, "")

	// Signing in again (a new session, now) lets the delete through.
	h.signIn(t, uid)
	h.clock.Advance(10 * time.Minute) // exactly 10 minutes old still counts
	h.expect(h.do("DELETE", "/api/account/data", h.token(uid), nil), 204, "")
	if p, e, m := h.dataCounts(uid); p+e+m != 0 {
		t.Errorf("rows after delete: progress %d, entitlement %d, member %d", p, e, m)
	}
	if h.mail.Count(email, mail.KindAccountDeleted) != 1 {
		t.Error("account-deleted email not sent once")
	}
}

// Neon's delete failing after ours: 502 {"reason":"retry"}, our rows gone, no email yet. The retry
// (Neon working again) deletes the Neon user, sends the email once in total, and answers 204.
func TestDeleteAccountNeonFailsThenRetry(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	h.neon.FailDeletes(http.StatusInternalServerError)
	r := h.do("DELETE", "/api/account/data", s, nil)
	h.expect(r, http.StatusBadGateway, "")
	if r.str("reason") != "retry" {
		t.Fatalf("body %s, want reason retry", r.Body)
	}
	if p, e, m := h.dataCounts(uid); p+e+m != 0 {
		t.Errorf("our rows after 502: progress %d, entitlement %d, member %d", p, e, m)
	}
	if n := h.count(`SELECT COUNT(*) FROM neon_auth."user" WHERE id = $1`, uid); n != 1 {
		t.Fatal("the Neon user went although Neon failed")
	}
	if h.mail.Count(email, mail.KindAccountDeleted) != 0 {
		t.Error("email sent before Neon's delete succeeded")
	}

	h.neon.FailDeletes(0)
	h.expect(h.do("DELETE", "/api/account/data", s, nil), 204, "")
	if n := h.count(`SELECT COUNT(*) FROM neon_auth."user" WHERE id = $1`, uid); n != 0 {
		t.Error("the Neon user is still there after the retry")
	}
	if n := h.mail.Count(email, mail.KindAccountDeleted); n != 1 {
		t.Errorf("account-deleted email sent %d times, want once", n)
	}
	if m, ok := h.mail.Last(email, mail.KindAccountDeleted); !ok || m.To != email {
		t.Errorf("email %+v", m)
	}
	if len(h.neon.Deletes()) != 2 {
		t.Errorf("Neon deletes %v, want 2 attempts", h.neon.Deletes())
	}
	if p, e, m := h.dataCounts(uid); p+e+m != 0 {
		t.Errorf("the retry re-created rows: progress %d, entitlement %d, member %d", p, e, m)
	}
}

// Without NEON_API_KEY (or NEON_PROJECT_ID) Go can't delete the Neon user: 503 before deleting
// anything.
func TestDeleteAccountNotConfigured(t *testing.T) {
	for name, mutate := range map[string]func(*config.Config){
		"no key":     func(c *config.Config) { c.NeonAPIKey = "" },
		"no project": func(c *config.Config) { c.NeonProjectID = "" },
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t, mutate)
			email := "rider@example.com"
			s := h.member(email)
			uid := h.userID(email)
			h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")
			h.expect(h.do("DELETE", "/api/account/data", s, nil), http.StatusServiceUnavailable, "unavailable")
			if p, e, m := h.dataCounts(uid); p != 1 || e != 1 || m != 1 {
				t.Errorf("rows after 503: progress %d, entitlement %d, member %d", p, e, m)
			}
			if len(h.neon.Deletes()) != 0 || len(h.mail.All()) != 0 {
				t.Error("503 reached Neon or sent mail")
			}
		})
	}
}

// A double-click: two concurrent deletes for the same fresh member both answer 204, and only the
// one whose Neon delete removed the user sends the email and writes the audit row.
func TestDeleteAccountTwiceAtOnce(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	var wg sync.WaitGroup
	codes := make([]int, 2)
	for i := range codes {
		wg.Add(1)
		go func() {
			defer wg.Done()
			codes[i] = h.doFrom(h.ip, "DELETE", "/api/account/data", s, nil).Code
		}()
	}
	wg.Wait()
	if codes[0] != 204 || codes[1] != 204 {
		t.Fatalf("codes %v, want both 204", codes)
	}
	if n := h.mail.Count(email, mail.KindAccountDeleted); n != 1 {
		t.Errorf("account-deleted email sent %d times, want once", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'account.deleted'`); n != 1 {
		t.Errorf("%d account.deleted audit rows, want 1", n)
	}
	if p, e, m := h.dataCounts(uid); p+e+m != 0 {
		t.Errorf("rows left: progress %d, entitlement %d, member %d", p, e, m)
	}
}

// Neon deletes the user but its answer is lost (here: a 500 after deleting), so Go answers 502.
// "Try again" then finds the user gone from neon_auth: that means already deleted, so it re-runs
// the delete of our rows and answers 204 (no email: the address went with the Neon user).
func TestDeleteAccountNeonAnswerLost(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	h.neon.FailAfterDeletes(http.StatusInternalServerError)
	r := h.do("DELETE", "/api/account/data", s, nil)
	h.expect(r, http.StatusBadGateway, "")
	if r.str("reason") != "retry" {
		t.Fatalf("body %s", r.Body)
	}
	if n := h.count(`SELECT COUNT(*) FROM neon_auth."user" WHERE id = $1`, uid); n != 0 {
		t.Fatal("the fake didn't delete the Neon user")
	}
	// A row left behind (say a request in flight when our transaction ran): the retry cleans it up.
	h.exec(`INSERT INTO progress (user_id, content_id, completed, updated_at) SELECT $1, id, true, now() FROM content LIMIT 1`, uid)

	h.neon.FailAfterDeletes(0)
	h.clock.Advance(time.Hour) // no recent-sign-in check: the sessions went with the user
	h.expect(h.do("DELETE", "/api/account/data", s, nil), 204, "")
	if p, e, m := h.dataCounts(uid); p+e+m != 0 {
		t.Errorf("rows after the retry: progress %d, entitlement %d, member %d", p, e, m)
	}
	if n := h.mail.Count(email, mail.KindAccountDeleted); n != 0 {
		t.Errorf("%d account-deleted emails; none can be sent without the address", n)
	}
	if len(h.neon.Deletes()) != 1 {
		t.Errorf("the retry called Neon: %v", h.neon.Deletes())
	}
}

// Go refuses an unsafe request without Origin, server-to-server calls included: Next's delete
// route must forward the browser's (already checked) Origin, or deleting can never succeed
// (final review C2). With no Origin or a foreign one nothing is deleted; with ours it works.
func TestDeleteAccountNeedsOrigin(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	h.expect(h.do("DELETE", "/api/account/data", s, nil, "Origin", ""), http.StatusForbidden, "bad_origin")
	h.expect(h.do("DELETE", "/api/account/data", s, nil, "Origin", "https://evil.example"), http.StatusForbidden, "bad_origin")
	if p, e, m := h.dataCounts(uid); p != 1 || e != 1 || m != 1 || len(h.neon.Deletes()) != 0 {
		t.Fatalf("a refused delete changed something: progress %d, entitlement %d, member %d, neon deletes %d", p, e, m, len(h.neon.Deletes()))
	}
	h.expect(h.do("DELETE", "/api/account/data", s, nil, "Origin", testOrigin), 204, "")
}

// A preview whose Neon Auth URL names the project's default (production) branch must never delete
// a Neon user there (final review I2): 503 before anything is deleted, here or in Neon.
func TestDeleteAccountRefusesDefaultBranchOnPreview(t *testing.T) {
	h := newHarness(t, func(c *config.Config) { c.Preview = true })
	h.neon.SetBranchFlags(map[string]any{"default": true, "primary": true})
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	h.expect(h.do("DELETE", "/api/account/data", s, nil), http.StatusServiceUnavailable, "")
	if p, e, m := h.dataCounts(uid); p != 1 || e != 1 || m != 1 {
		t.Errorf("rows after 503: progress %d, entitlement %d, member %d", p, e, m)
	}
	if len(h.neon.Deletes()) != 0 || h.mail.Count(email, mail.KindAccountDeleted) != 0 {
		t.Error("the default branch was touched or the email sent")
	}

	// A preview on its own branch (the fake's default flags) deletes as usual.
	h2 := newHarness(t, func(c *config.Config) { c.Preview = true })
	s2 := h2.member(email)
	h2.expect(h2.do("DELETE", "/api/account/data", s2, nil), 204, "")
}

// Neon answering 404 for a user who is still in neon_auth."user" (the branch lookup went to the
// wrong branch, say) is not "already deleted": 502 {"reason":"retry"}, logged without secrets, no
// email and no account.deleted audit (final review M4).
func TestDeleteAccountNeon404ButUserRemains(t *testing.T) {
	h := newHarness(t)
	logs := captureLog(t)
	email := "rider@example.com"
	s := h.member(email)
	uid := h.userID(email)
	h.neon.OnDelete(func(string) bool { return false }) // 404, and the user stays

	r := h.do("DELETE", "/api/account/data", s, nil)
	h.expect(r, http.StatusBadGateway, "")
	if r.str("reason") != "retry" {
		t.Fatalf("body %s, want reason retry", r.Body)
	}
	if h.count(`SELECT COUNT(*) FROM neon_auth."user" WHERE id = $1`, uid) != 1 {
		t.Fatal("the stand-in user went")
	}
	if h.mail.Count(email, mail.KindAccountDeleted) != 0 || h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'account.deleted'`) != 0 {
		t.Error("a 404 with the user still there sent the email or wrote the audit row")
	}
	out := logs.String()
	if !strings.Contains(out, "404") || strings.Contains(out, h.neon.Key) || strings.Contains(out, email) || strings.Contains(out, s) {
		t.Errorf("log %q: want the 404 noted, no key, address or token", out)
	}
}
