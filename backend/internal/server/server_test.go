package server

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/auth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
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

// Route walk over the real server: every non-public route answers 401 with no cookie, a garbage
// cookie, an expired session, a session past its absolute limit and a revoked session.
func TestRouteWalk(t *testing.T) {
	h := newHarness(t)
	routes := api.Routes(h.s)

	// Sessions to break. Day 0: two sessions. "absolute" stays active; "expired" doesn't.
	absolute := h.signUp("absolute@example.com")
	expired := h.signUp("expired@example.com")
	for i := 0; i < 2; i++ { // days 25 and 50: under 7 days left, so the sliding expiry extends
		h.clock.Advance(25 * 24 * time.Hour)
		h.expect(h.do("GET", "/api/content", absolute, nil), 200, "")
	}
	revoked := h.signUp("revoked@example.com")
	h.expect(h.do("POST", "/api/auth/sign-out", revoked, map[string]any{}), 204, "")

	cases := map[string]string{"none": "", "garbage": "not-a-real-token", "expired (idle)": expired, "revoked": revoked}
	for i, rt := range routes {
		for name, cookie := range cases {
			r := h.do(rt.Method, path(rt), cookie, bodyFor(rt))
			if rt.Access == api.Public {
				if r.Code == 401 && r.str("error") == "unauthenticated" {
					t.Errorf("public %s with %s cookie = 401 unauthenticated", rt.Key(), name)
				}
				continue
			}
			if r.Code != 401 || r.str("error") != "unauthenticated" {
				t.Errorf("%s with %s cookie = %d %s, want 401 unauthenticated", rt.Key(), name, r.Code, r.Body)
			}
		}
		if rt.Access == api.Cron {
			// A session never opens a Cron route; the CRON_SECRET bearer does.
			if r := h.do(rt.Method, path(rt), h.signUp(fmt.Sprintf("cron%d@example.com", i)), nil); r.Code != 401 {
				t.Errorf("%s with a live session = %d, want 401", rt.Key(), r.Code)
			}
			if r := h.do(rt.Method, path(rt), "", nil, "Authorization", "Bearer "+testCronSecret); r.Code == 401 {
				t.Errorf("%s with the cron secret = 401", rt.Key())
			}
			continue
		}
		// A live session gets past the middleware on every route (whatever the handler then says).
		// (A fresh verified account each time: no password proof, so DELETE /api/account stops at step-up.)
		live := h.signUp(fmt.Sprintf("live%d@example.com", i))
		if r := h.do(rt.Method, path(rt), live, bodyFor(rt)); r.Code == 401 && r.str("error") == "unauthenticated" {
			t.Errorf("%s with a live session = 401", rt.Key())
		}
	}

	// Absolute limit: still alive on day 89 despite activity, gone after day 90.
	h.clock.Advance(25 * 24 * time.Hour) // day 75
	h.expect(h.do("GET", "/api/content", absolute, nil), 200, "")
	h.clock.Advance(14 * 24 * time.Hour) // day 89
	h.expect(h.do("GET", "/api/content", absolute, nil), 200, "")
	h.clock.Advance(24 * time.Hour) // day 90
	h.expect(h.do("GET", "/api/content", absolute, nil), 401, "unauthenticated")
}

func TestUnknownRoutes(t *testing.T) {
	h := newHarness(t)
	s := h.signUp("rider@example.com")
	h.expect(h.do("GET", "/api/nope", "", nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/nope", s, nil), 404, "not_found")
	h.expect(h.do("GET", "/api/content/no-such-slug", s, nil), 404, "not_found")
	h.expect(h.do("GET", "/api/content/", s, nil), 404, "not_found")
}

func TestPathTricksOnRealServer(t *testing.T) {
	h := newHarness(t)
	s := h.signUp("rider@example.com")
	for _, c := range []struct {
		method, path, cookie string
		want                 int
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
		if r := h.do(c.method, c.path, c.cookie, nil); r.Code != c.want {
			t.Errorf("%s %s = %d, want %d", c.method, c.path, r.Code, c.want)
		}
	}
}

func TestSignUpVerifyFlowAndNavCookie(t *testing.T) {
	h := newHarness(t)
	r := h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "Rider@Example.com", "password": goodPW, "name": " Sam "})
	h.expect(r, 202, "")
	if r.Body.String() != "{\"ok\":true}\n" {
		t.Fatalf("body %q", r.Body)
	}
	// No session before verification.
	h.expect(h.signIn("rider@example.com", goodPW), 403, "email_not_verified")

	code := h.lastCode("Rider@Example.com")
	r = h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": "rider@EXAMPLE.com", "code": code})
	h.expect(r, 200, "")
	user := r.body["user"].(map[string]any)
	if user["email"] != "Rider@Example.com" || user["name"] != "Sam" || user["emailVerified"] != true || !strings.HasPrefix(user["id"].(string), "usr_") {
		t.Fatalf("user %v", user)
	}
	sess := h.session(r)
	hint, ok := r.cookie(api.NavHintCookie)
	if !ok || hint.Value != "1" || hint.HttpOnly || hint.Path != "/" {
		t.Fatalf("nav hint cookie %+v", hint)
	}
	sc, _ := r.cookie(h.s.cookies.Name)
	if !sc.HttpOnly || sc.Secure || sc.MaxAge != hint.MaxAge || sc.MaxAge != int(sessionIdle/time.Second) {
		t.Fatalf("session cookie %+v vs hint %+v", sc, hint)
	}

	me := h.do("GET", "/api/me", sess, nil)
	h.expect(me, 200, "")
	if fmt.Sprint(me.body["tiers"]) != "[member]" || me.body["reauthUntil"] != nil {
		t.Fatalf("me %s", me.Body)
	}
	// Sign-in sets last_auth_at, so reauthUntil appears.
	r = h.signIn("RIDER@example.com", goodPW)
	h.expect(r, 200, "")
	if h.session(r) == sess {
		t.Fatal("sign-in must issue a new session token")
	}
	me = h.do("GET", "/api/me", h.session(r), nil)
	if me.str("reauthUntil") != api.Time(h.clock.Now().Add(10*time.Minute)) {
		t.Fatalf("reauthUntil %v", me.body["reauthUntil"])
	}

	// Sign-out clears both cookies and is idempotent.
	out := h.do("POST", "/api/auth/sign-out", sess, map[string]any{})
	h.expect(out, 204, "")
	for _, name := range []string{h.s.cookies.Name, api.NavHintCookie} {
		if c, ok := out.cookie(name); !ok || c.MaxAge >= 0 {
			t.Errorf("sign-out did not clear %s: %+v", name, c)
		}
	}
	h.expect(h.do("GET", "/api/content", sess, nil), 401, "unauthenticated")
	h.expect(h.do("POST", "/api/auth/sign-out", sess, map[string]any{}), 204, "")
	h.expect(h.do("POST", "/api/auth/sign-out", "", nil), 204, "")

	// A stale cookie is cleared on any request.
	stale := h.do("GET", "/api/me", sess, nil)
	if c, ok := stale.cookie(api.NavHintCookie); !ok || c.MaxAge >= 0 {
		t.Errorf("stale session did not clear the nav hint")
	}
	if stale.body["user"] != nil {
		t.Errorf("stale session /api/me = %s", stale.Body)
	}
}

func TestAuthConfig(t *testing.T) {
	h := newHarness(t)
	r := h.do("GET", "/api/auth/config", "", nil)
	h.expect(r, 200, "")
	want := `{"methods":["password"],"passwordMaxLength":128,"passwordMinLength":15,"signUp":"open","turnstileSiteKey":null}`
	if strings.TrimSpace(r.Body.String()) != want {
		t.Fatalf("config %s", r.Body)
	}
}

func TestSignUpValidation(t *testing.T) {
	h := newHarness(t)
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "not-an-email", "password": goodPW}), 400, "invalid_request")
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "a@b.co"}), 400, "invalid_request")
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "a@b.co", "password": goodPW, "name": strings.Repeat("x", 81)}), 400, "invalid_request")
	h.expect(h.do("POST", "/api/auth/sign-up", "", "not an object"), 400, "invalid_request")
	r := h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "rider@example.com", "password": "short"})
	h.expect(r, 400, "weak_password")
	if fmt.Sprint(r.body["reasons"]) != "[too_short]" || r.body["minLength"] != float64(15) {
		t.Fatalf("weak body %s", r.Body)
	}
	r = h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "sam.rider@example.com", "password": "i am sam.rider on a bike"})
	h.expect(r, 400, "weak_password")
	if fmt.Sprint(r.body["reasons"]) != "[contains_email]" {
		t.Fatalf("reasons %v", r.body["reasons"])
	}
	if n := h.count(`SELECT COUNT(*) FROM users`); n != 0 {
		t.Fatalf("%d users created by invalid sign-ups", n)
	}
}

// Enumeration: sign-up, resend and forgot answer identically for unknown, unverified and
// verified addresses; sign-in answers identically for an unknown email and a wrong password.
func TestNoEnumeration(t *testing.T) {
	h := newHarness(t)
	h.signUp("verified@example.com")
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "pending@example.com", "password": goodPW}), 202, "")

	for _, ep := range []string{"/api/auth/sign-up", "/api/auth/verify-email/resend", "/api/auth/password/forgot"} {
		var first string
		for _, email := range []string{"nobody@example.com", "pending@example.com", "verified@example.com"} {
			r := h.do("POST", ep, "", map[string]any{"email": email, "password": otherPW})
			got := fmt.Sprintf("%d %s", r.Code, r.Body)
			if first == "" {
				first = got
			} else if got != first {
				t.Errorf("%s for %s = %q, for nobody = %q", ep, email, got, first)
			}
		}
	}
	// The verified account's password was not replaced by the duplicate sign-up, and the owner was told.
	h.expect(h.signIn("verified@example.com", goodPW), 200, "")
	if h.mail.Count("verified@example.com", mail.KindAlreadyRegistered) != 1 {
		t.Error("the owner of a verified address was not emailed about the duplicate sign-up")
	}

	before := h.s.dummyVerifies.Load()
	wrong := h.signIn("verified@example.com", otherPW)
	unknown := h.signIn("nobody-at-all@example.com", otherPW)
	if wrong.Code != 401 || unknown.Code != 401 || wrong.Body.String() != unknown.Body.String() {
		t.Fatalf("wrong password %d %s vs unknown email %d %s", wrong.Code, wrong.Body, unknown.Code, unknown.Body)
	}
	if h.s.dummyVerifies.Load() != before+1 {
		t.Fatal("unknown email did not run the dummy argon2 verify")
	}
}

func TestUnverifiedSignUpReplacesPendingPassword(t *testing.T) {
	h := newHarness(t)
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "rider@example.com", "password": goodPW}), 202, "")
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "rider@example.com", "password": otherPW}), 202, "")
	r := h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": "rider@example.com", "code": h.lastCode("rider@example.com")})
	h.expect(r, 200, "")
	h.expect(h.signIn("rider@example.com", goodPW), 401, "invalid_credentials")
	h.expect(h.signIn("rider@example.com", otherPW), 200, "")
}

func TestVerifyCodeRules(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": email, "password": goodPW}), 202, "")
	code := h.lastCode(email)
	wrong := fmt.Sprintf("%06d", (mustAtoi(code)+1)%1_000_000)

	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": "12345"}), 400, "invalid_token")
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": "abcdef"}), 400, "invalid_token")
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": "other@example.com", "code": code}), 400, "invalid_token")

	// 5 attempts per code (the two malformed ones above don't count): 5 wrong, then the right one fails.
	for i := 0; i < 5; i++ {
		h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": wrong}), 400, "invalid_token")
	}
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": code}), 400, "invalid_token")

	// A new code replaces the old one; codes expire after 10 minutes.
	h.expect(h.do("POST", "/api/auth/verify-email/resend", "", map[string]any{"email": email}), 202, "")
	code2 := h.lastCode(email)
	h.clock.Advance(10*time.Minute + time.Second)
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": code2}), 400, "invalid_token")

	h.expect(h.do("POST", "/api/auth/verify-email/resend", "", map[string]any{"email": email}), 202, "")
	code3 := h.lastCode(email)
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": code3}), 200, "")
	// Single use.
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": code3}), 400, "invalid_token")

	// Codes are stored hashed.
	if n := h.count(`SELECT COUNT(*) FROM email_tokens WHERE position(convert_to($1, 'UTF8') in token_hash) > 0`, code3); n != 0 {
		t.Fatal("a verify code is stored in plain text")
	}
	if n := h.count(`SELECT COUNT(*) FROM entitlements WHERE tier = 'member' AND source = 'signup'`); n != 1 {
		t.Fatalf("%d member entitlements, want 1", n)
	}
}

func mustAtoi(s string) int {
	n, err := strconv.Atoi(s)
	if err != nil {
		panic(err)
	}
	return n
}

func TestMailQuotaPerAddress(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": email, "password": goodPW}), 202, "")
	for i := 0; i < 10; i++ {
		h.expect(h.do("POST", "/api/auth/verify-email/resend", "", map[string]any{"email": email}), 202, "")
	}
	if n := h.mail.Count(email, mail.KindVerifyCode); n != mailPerHour {
		t.Fatalf("%d codes sent in an hour, want %d", n, mailPerHour)
	}
	h.clock.Advance(time.Hour + time.Second)
	h.expect(h.do("POST", "/api/auth/verify-email/resend", "", map[string]any{"email": email}), 202, "")
	if n := h.mail.Count(email, mail.KindVerifyCode); n != mailPerHour+1 {
		t.Fatalf("quota did not reset after an hour: %d", n)
	}
}

func retryAfter(t *testing.T, r resp) time.Duration {
	t.Helper()
	n, err := strconv.Atoi(r.Header().Get("Retry-After"))
	if err != nil || n < 1 {
		t.Fatalf("Retry-After %q", r.Header().Get("Retry-After"))
	}
	return time.Duration(n) * time.Second
}

// Throttle and lock: delays from the 5th failure, a 15-minute lock after the 10th, the same for
// unknown emails, a lock email once, and the lock lifting after 15 minutes.
func TestThrottleAndLock(t *testing.T) {
	for _, known := range []bool{true, false} {
		t.Run(fmt.Sprintf("known=%v", known), func(t *testing.T) {
			h := newHarness(t)
			email := "nobody@example.com"
			if known {
				email = "rider@example.com"
				h.signUp(email)
			}
			failures := 0
			var delays []time.Duration
			for failures < lockAfter {
				r := h.signIn(email, otherPW)
				if r.Code == 429 {
					h.expect(r, 429, "rate_limited")
					d := retryAfter(t, r)
					delays = append(delays, d)
					h.clock.Advance(d)
					continue
				}
				h.expect(r, 401, "invalid_credentials")
				failures++
			}
			if fmt.Sprint(delays) != "[1s 2s 4s 8s 16s]" {
				t.Errorf("delays %v, want 1s 2s 4s 8s 16s", delays)
			}
			// Locked: even the right password gets 429, with about 15 minutes to wait.
			r := h.signIn(email, goodPW)
			h.expect(r, 429, "rate_limited")
			if d := retryAfter(t, r); d < 14*time.Minute || d > 15*time.Minute {
				t.Errorf("lock Retry-After %v", d)
			}
			if known {
				if n := h.mail.Count(email, mail.KindAccountLocked); n != 1 {
					t.Errorf("%d lock emails, want 1", n)
				}
			}
			h.clock.Advance(lockFor)
			r = h.signIn(email, goodPW)
			if known {
				h.expect(r, 200, "")
			} else {
				h.expect(r, 401, "invalid_credentials")
			}
		})
	}
}

func TestIPThrottleAcrossAccounts(t *testing.T) {
	h := newHarness(t)
	for i := 0; i < throttleFrom; i++ {
		h.expect(h.signIn(fmt.Sprintf("spray%d@example.com", i), otherPW), 401, "invalid_credentials")
	}
	h.expect(h.signIn("spray-next@example.com", otherPW), 429, "rate_limited")
	h.ip = "198.51.100.7" // another IP isn't affected
	h.expect(h.signIn("spray-next@example.com", otherPW), 401, "invalid_credentials")
}

func TestResetClearsLockAndRevokesSessions(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	first := h.signUp(email)
	second := h.session(h.signIn(email, goodPW))

	// Lock the account.
	for failures := 0; failures < lockAfter; {
		r := h.signIn(email, otherPW)
		if r.Code == 429 {
			h.clock.Advance(retryAfter(t, r))
			continue
		}
		failures++
	}
	h.expect(h.signIn(email, goodPW), 429, "rate_limited")

	// Reset works while locked.
	h.ip = "198.51.100.9" // the IP throttle is separate from the account lock
	h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": email}, "Host", "evil.example"), 202, "")
	token := h.lastResetToken(email) // also asserts the link uses PUBLIC_ORIGIN, not Host
	h.expect(h.do("POST", "/api/auth/password/reset", "", map[string]any{"token": token, "password": "short"}), 400, "weak_password")
	r := h.do("POST", "/api/auth/password/reset", "", map[string]any{"token": token, "password": otherPW})
	h.expect(r, 200, "")
	fresh := h.session(r)
	if r.body["user"].(map[string]any)["email"] != email {
		t.Fatalf("reset body %s", r.Body)
	}

	// Every earlier session is gone; the new one works.
	h.expect(h.do("GET", "/api/content", first, nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/content", second, nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/content", fresh, nil), 200, "")
	if n := h.count(`SELECT COUNT(*) FROM sessions WHERE user_id = $1`, h.userID(email)); n != 1 {
		t.Fatalf("%d sessions after reset, want 1", n)
	}
	// Token is single use; the lock is cleared; the old password is dead.
	h.expect(h.do("POST", "/api/auth/password/reset", "", map[string]any{"token": token, "password": otherPW}), 400, "invalid_token")
	h.expect(h.signIn(email, goodPW), 401, "invalid_credentials")
	h.expect(h.signIn(email, otherPW), 200, "")
	if h.mail.Count(email, mail.KindPasswordChanged) != 1 {
		t.Error("no password-changed email after reset")
	}
}

func TestResetTokenRules(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	h.signUp(email)
	h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": email}), 202, "")
	old := h.lastResetToken(email)
	h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": email}), 202, "")
	cur := h.lastResetToken(email)
	h.expect(h.do("POST", "/api/auth/password/reset", "", map[string]any{"token": old, "password": otherPW}), 400, "invalid_token")
	h.expect(h.do("POST", "/api/auth/password/reset", "", map[string]any{"token": "made-up", "password": otherPW}), 400, "invalid_token")
	h.clock.Advance(resetTTL + time.Second)
	h.expect(h.do("POST", "/api/auth/password/reset", "", map[string]any{"token": cur, "password": otherPW}), 400, "invalid_token")
	if n := h.count(`SELECT COUNT(*) FROM email_tokens WHERE token_hash = convert_to($1, 'UTF8')`, cur); n != 0 {
		t.Fatal("reset token stored in plain text")
	}
	// Unverified accounts get a verify code instead of a reset link; unknown get nothing.
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "pending@example.com", "password": goodPW}), 202, "")
	h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": "pending@example.com"}), 202, "")
	if h.mail.Count("pending@example.com", mail.KindResetLink) != 0 || h.mail.Count("pending@example.com", mail.KindVerifyCode) != 2 {
		t.Fatalf("pending account mail: %+v", h.mail.All())
	}
}

func TestChangePasswordRevokesOtherSessions(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	a := h.signUp(email)
	b := h.session(h.signIn(email, goodPW))

	h.expect(h.do("POST", "/api/account/password", a, map[string]any{"currentPassword": otherPW, "newPassword": otherPW}), 401, "invalid_credentials")
	h.expect(h.do("POST", "/api/account/password", a, map[string]any{"currentPassword": goodPW, "newPassword": "short"}), 400, "weak_password")
	r := h.do("POST", "/api/account/password", a, map[string]any{"currentPassword": goodPW, "newPassword": otherPW})
	h.expect(r, 204, "")
	rotated := h.session(r)
	if rotated == a {
		t.Fatal("current session not rotated")
	}
	h.expect(h.do("GET", "/api/content", a, nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/content", b, nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/content", rotated, nil), 200, "")
	h.expect(h.signIn(email, otherPW), 200, "")
}

func TestStepUpDeleteAndCascade(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	s := h.signUp(email) // verify gives a session without a password proof
	uid := h.userID(email)
	h.expect(h.do("PUT", "/api/progress/roundabouts-101", s, map[string]any{"completed": true}), 200, "")

	r := h.do("DELETE", "/api/account", s, nil)
	h.expect(r, 403, "reauth_required")
	if fmt.Sprint(r.body["methods"]) != "[password]" {
		t.Fatalf("methods %v", r.body["methods"])
	}
	h.expect(h.do("POST", "/api/account/reauth", s, map[string]any{"password": otherPW}), 401, "invalid_credentials")
	r = h.do("POST", "/api/account/reauth", s, map[string]any{"password": goodPW})
	h.expect(r, 200, "")
	if r.str("reauthUntil") != api.Time(h.clock.Now().Add(10*time.Minute)) {
		t.Fatalf("reauthUntil %s", r.Body)
	}
	h.clock.Advance(10*time.Minute + time.Second)
	h.expect(h.do("DELETE", "/api/account", s, nil), 403, "reauth_required")
	h.expect(h.do("POST", "/api/account/reauth", s, map[string]any{"password": goodPW}), 200, "")

	r = h.do("DELETE", "/api/account", s, nil)
	h.expect(r, 204, "")
	if c, ok := r.cookie(api.NavHintCookie); !ok || c.MaxAge >= 0 {
		t.Error("delete did not clear the nav hint")
	}
	h.expect(h.do("GET", "/api/me", s, nil), 200, "")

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
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'signup.created' AND user_id IS NULL AND user_agent IS NULL`); n != 1 {
		t.Errorf("audit rows not anonymised (%d)", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM users WHERE email_norm = $1`, email); n != 0 {
		t.Error("user row survived")
	}
}

func TestRevokeAllSessions(t *testing.T) {
	h := newHarness(t)
	a := h.signUp("rider@example.com")
	b := h.session(h.signIn("rider@example.com", goodPW))
	r := h.do("DELETE", "/api/account/sessions", a, nil)
	h.expect(r, 204, "")
	if c, ok := r.cookie(h.s.cookies.Name); !ok || c.MaxAge >= 0 {
		t.Error("cookie not cleared")
	}
	h.expect(h.do("GET", "/api/content", a, nil), 401, "")
	h.expect(h.do("GET", "/api/content", b, nil), 401, "")
}

func TestUpdateAccount(t *testing.T) {
	h := newHarness(t)
	s := h.signUp("rider@example.com")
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
}

func TestTiersAndContent(t *testing.T) {
	h := newHarness(t)
	s := h.signUp("rider@example.com")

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

func TestSlidingRefresh(t *testing.T) {
	h := newHarness(t)
	s := h.signUp("rider@example.com")
	h.clock.Advance(20 * 24 * time.Hour) // 10 days left: no refresh
	if _, ok := h.do("GET", "/api/me", s, nil).cookie(h.s.cookies.Name); ok {
		t.Error("refreshed with more than 7 days left")
	}
	h.clock.Advance(4 * 24 * time.Hour) // 6 days left: refresh
	r := h.do("GET", "/api/me", s, nil)
	c, ok := r.cookie(h.s.cookies.Name)
	if !ok || c.Value != s || c.MaxAge != int(sessionIdle/time.Second) {
		t.Fatalf("no refresh: %+v", c)
	}
	if _, ok := r.cookie(api.NavHintCookie); !ok {
		t.Error("nav hint not refreshed with the session")
	}
	h.clock.Advance(29 * 24 * time.Hour)
	h.expect(h.do("GET", "/api/content", s, nil), 200, "")
}

func TestRehashOnLogin(t *testing.T) {
	h := newHarness(t)
	h.signUp("rider@example.com")
	stronger := auth.Params{Memory: 128, Time: 2, Threads: 1}
	s2 := New(Options{Config: withArgon(h.s.cfg, stronger), Client: h.ent, Mailer: h.mail, Now: h.clock.Now})
	h.h = s2.Handler()
	h.s = s2
	h.expect(h.signIn("rider@example.com", goodPW), 200, "")
	var hash string
	h.pool.QueryRow(`SELECT hash FROM password_credentials`).Scan(&hash)
	if !strings.HasPrefix(hash, "$argon2id$v=19$m=128,t=2,p=1$") {
		t.Fatalf("not rehashed: %s", hash)
	}
}

func withArgon(c config.Config, p auth.Params) config.Config {
	c.Argon2 = p
	return c
}

func TestInviteMode(t *testing.T) {
	h := newHarness(t, func(c *config.Config) { c.SignupMode = "invite" })
	if r := h.do("GET", "/api/auth/config", "", nil); r.str("signUp") != "invite" {
		t.Fatalf("config %s", r.Body)
	}
	if err := h.s.Invite(context.Background(), "Friend@Example.com"); err != nil {
		t.Fatal(err)
	}
	h.signUp("friend@example.com") // invited: works

	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": "stranger@example.com", "password": goodPW}), 202, "")
	if h.mail.Count("stranger@example.com", mail.KindInviteOnly) != 1 || h.mail.Count("stranger@example.com", mail.KindVerifyCode) != 0 {
		t.Fatalf("stranger mail %+v", h.mail.All())
	}
	// Even with a valid code, verification answers signup_closed and activates nothing.
	code, err := h.s.issueVerifyCode(context.Background(), h.userID("stranger@example.com"))
	if err != nil {
		t.Fatal(err)
	}
	r := h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": "stranger@example.com", "code": code})
	h.expect(r, 403, "signup_closed")
	if _, ok := r.cookie(h.s.cookies.Name); ok {
		t.Error("signup_closed set a session cookie")
	}
	if n := h.count(`SELECT COUNT(*) FROM users WHERE email_norm = 'stranger@example.com' AND email_verified_at IS NOT NULL`); n != 0 {
		t.Error("stranger activated")
	}
}

func TestRequestLimiter(t *testing.T) {
	h := newHarness(t, func(c *config.Config) { c.RateLimitPerMinute = 3 })
	for i := 0; i < 3; i++ {
		h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": "a@example.com"}), 202, "")
	}
	r := h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": "a@example.com"})
	h.expect(r, 429, "rate_limited")
	retryAfter(t, r)
	h.clock.Advance(time.Minute)
	h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": "a@example.com"}), 202, "")
}

func TestCleanup(t *testing.T) {
	h := newHarness(t)
	h.signUp("rider@example.com")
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
// runs Cleanup: an expired session is gone afterwards, a live one stays.
func TestScheduledCleanup(t *testing.T) {
	h := newHarness(t)
	h.signUp("old@example.com")
	h.clock.Advance(91 * 24 * time.Hour) // past the 90-day absolute limit
	fresh := h.signUp("fresh@example.com")
	if n := h.count(`SELECT count(*) FROM sessions`); n != 2 {
		t.Fatalf("sessions before = %d, want 2", n)
	}
	h.expect(h.do("GET", "/api/internal/cleanup", "", nil), 401, "unauthenticated")
	h.expect(h.do("GET", "/api/internal/cleanup", "", nil, "Authorization", "Bearer "+testCronSecret), 204, "")
	if n := h.count(`SELECT count(*) FROM sessions`); n != 1 {
		t.Errorf("sessions after = %d, want 1", n)
	}
	h.expect(h.do("GET", "/api/me", fresh, nil), 200, "")
}
