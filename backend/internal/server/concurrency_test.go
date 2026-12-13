package server

import (
	"context"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
)

// The old embedded database ran every transaction as BEGIN IMMEDIATE, which serialised the read-modify-write paths.
// Postgres runs READ COMMITTED, so these tests fire the same request from many goroutines at once
// and check that exactly the allowed number succeed. Run them with -race -count=5.

const parallel = 20

// concurrentHarness is a harness whose hasher admits every request at once, so requests overlap
// in the database instead of queueing for an argon2 slot.
func concurrentHarness(t *testing.T) *harness {
	return newHarness(t, func(c *config.Config) { c.HashConcurrency = parallel * 2 })
}

// together runs fn(0..n-1) in n goroutines released at the same moment, and waits for them all.
func together(n int, fn func(i int)) {
	var ready, done sync.WaitGroup
	start := make(chan struct{})
	ready.Add(n)
	done.Add(n)
	for i := 0; i < n; i++ {
		go func() {
			defer done.Done()
			ready.Done()
			<-start
			fn(i)
		}()
	}
	ready.Wait()
	close(start)
	done.Wait()
}

// statuses tallies response codes.
type statuses struct {
	mu sync.Mutex
	n  map[string]int
}

func (s *statuses) add(r resp) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.n == nil {
		s.n = map[string]int{}
	}
	s.n[fmt.Sprintf("%d %s", r.Code, r.str("error"))]++
}

func (s *statuses) get(key string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.n[key]
}

// Every failure that is reported (401) is counted: no lost increments.
func TestConcurrentThrottleCountsEveryFailure(t *testing.T) {
	h := concurrentHarness(t)
	email := "rider@example.com"
	h.signUp(email)
	var got statuses
	together(parallel, func(i int) {
		// Distinct IPs: this is about the account key, not the IP key.
		got.add(h.doFrom(fmt.Sprintf("198.51.100.%d", i+1), "POST", "/api/auth/sign-in", "",
			map[string]any{"email": email, "password": otherPW}))
	})
	failed, throttled := got.get("401 invalid_credentials"), got.get("429 rate_limited")
	if failed+throttled != parallel || failed == 0 {
		t.Fatalf("responses %v; want only 401 invalid_credentials and 429 rate_limited", got.n)
	}
	stored := h.count(`SELECT failures FROM login_throttle WHERE key = $1`, h.s.accountKey(email))
	if stored != failed {
		t.Fatalf("stored failures = %d, but %d sign-ins were answered 401 (lost increments)", stored, failed)
	}
}

// throttleFail itself, without the throttleWait gate in front: parallel failures for one key
// count up one by one, and the lock engages exactly when the count reaches lockAfter.
func TestConcurrentThrottleFailLocksAtThreshold(t *testing.T) {
	h := concurrentHarness(t)
	key := h.s.accountKey("nobody@example.com")
	var mu sync.Mutex
	locks := 0
	together(parallel, func(int) {
		locked, err := h.s.throttleFail(context.Background(), key, accountDecay, lockAfter)
		if err != nil {
			t.Error(err)
			return
		}
		if locked {
			mu.Lock()
			locks++
			mu.Unlock()
		}
	})
	if n := h.count(`SELECT failures FROM login_throttle WHERE key = $1`, key); n != parallel {
		t.Fatalf("failures = %d after %d concurrent failures (lost increments)", n, parallel)
	}
	// Counts 1..lockAfter-1 don't lock; lockAfter..parallel do: one per failure at or past it.
	if want := parallel - lockAfter + 1; locks != want {
		t.Fatalf("%d failures reported a lock, want %d (lock from failure %d)", locks, want, lockAfter)
	}
	if n := h.count(`SELECT COUNT(*) FROM login_throttle WHERE key = $1 AND locked_until = $2`, key, h.clock.Now().Add(lockFor)); n != 1 {
		t.Fatal("key not locked for lockFor")
	}
	wait, err := h.s.throttleWait(context.Background(), key, accountDecay)
	if err != nil || wait != lockFor {
		t.Fatalf("wait after lock = %v, %v; want %v", wait, err, lockFor)
	}
}

func TestConcurrentVerifyCodeIsSingleUse(t *testing.T) {
	h := concurrentHarness(t)
	email := "rider@example.com"
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": email, "password": goodPW}), 202, "")
	code := h.lastCode(email)
	var got statuses
	together(parallel, func(i int) {
		got.add(h.doFrom(fmt.Sprintf("198.51.100.%d", i+1), "POST", "/api/auth/verify-email", "",
			map[string]any{"email": email, "code": code}))
	})
	if got.get("200 ") != 1 || got.get("400 invalid_token") != parallel-1 {
		t.Fatalf("responses %v; want exactly one 200 and %d invalid_token", got.n, parallel-1)
	}
	uid := h.userID(email)
	if n := h.count(`SELECT COUNT(*) FROM sessions WHERE user_id = $1`, uid); n != 1 {
		t.Fatalf("%d sessions issued, want 1", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM users WHERE id = $1 AND email_verified_at IS NOT NULL`, uid); n != 1 {
		t.Fatal("user not verified")
	}
	if n := h.count(`SELECT COUNT(*) FROM entitlements WHERE user_id = $1`, uid); n != 1 {
		t.Fatalf("%d entitlements, want 1", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'signup.verified'`); n != 1 {
		t.Fatalf("%d signup.verified events, want 1", n)
	}
}

func TestConcurrentWrongCodesStopAtMaxAttempts(t *testing.T) {
	h := concurrentHarness(t)
	email := "rider@example.com"
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": email, "password": goodPW}), 202, "")
	code := h.lastCode(email)
	wrong := fmt.Sprintf("%06d", (mustAtoi(code)+1)%1_000_000)
	var got statuses
	together(parallel, func(i int) {
		got.add(h.doFrom(fmt.Sprintf("198.51.100.%d", i+1), "POST", "/api/auth/verify-email", "",
			map[string]any{"email": email, "code": wrong}))
	})
	if got.get("400 invalid_token") != parallel {
		t.Fatalf("responses %v", got.n)
	}
	if n := h.count(`SELECT MAX(attempts) FROM email_tokens WHERE user_id = $1`, h.userID(email)); n != verifyMaxAttempts {
		t.Fatalf("attempts = %d after %d parallel wrong codes, want exactly %d", n, parallel, verifyMaxAttempts)
	}
	if n := h.count(`SELECT COUNT(*) FROM audit_log WHERE event = 'verify.failed'`); n != verifyMaxAttempts {
		t.Fatalf("%d codes were compared, want %d", n, verifyMaxAttempts)
	}
	// The code is spent: even the right one fails now.
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": code}), 400, "invalid_token")
}

func TestConcurrentResetTokenIsSingleUse(t *testing.T) {
	h := concurrentHarness(t)
	email := "rider@example.com"
	h.signUp(email)
	h.expect(h.do("POST", "/api/auth/password/forgot", "", map[string]any{"email": email}), 202, "")
	token := h.lastResetToken(email)
	var got statuses
	together(parallel, func(i int) {
		got.add(h.doFrom(fmt.Sprintf("198.51.100.%d", i+1), "POST", "/api/auth/password/reset", "",
			map[string]any{"token": token, "password": otherPW}))
	})
	if got.get("200 ") != 1 || got.get("400 invalid_token") != parallel-1 {
		t.Fatalf("responses %v; want exactly one 200 and %d invalid_token", got.n, parallel-1)
	}
	if n := h.count(`SELECT COUNT(*) FROM sessions WHERE user_id = $1`, h.userID(email)); n != 1 {
		t.Fatalf("%d sessions after the reset, want 1", n)
	}
	if n := h.mail.Count(email, mail.KindPasswordChanged); n != 1 {
		t.Fatalf("%d password-changed emails, want 1", n)
	}
}

func TestConcurrentMailQuotaAllowsExactlyTheRest(t *testing.T) {
	h := concurrentHarness(t)
	email := "rider@example.com"
	h.expect(h.do("POST", "/api/auth/sign-up", "", map[string]any{"email": email, "password": goodPW}), 202, "") // 1 of 5
	for i := 0; i < mailPerHour-2; i++ {
		h.expect(h.do("POST", "/api/auth/verify-email/resend", "", map[string]any{"email": email}), 202, "") // 2..4 of 5
	}
	if n := h.mail.Count(email, mail.KindVerifyCode); n != mailPerHour-1 {
		t.Fatalf("setup sent %d codes, want %d", n, mailPerHour-1)
	}
	together(parallel, func(i int) {
		r := h.doFrom(fmt.Sprintf("198.51.100.%d", i+1), "POST", "/api/auth/verify-email/resend", "", map[string]any{"email": email})
		if r.Code != 202 {
			t.Errorf("resend = %d %s", r.Code, r.Body)
		}
	})
	if n := h.mail.Count(email, mail.KindVerifyCode); n != mailPerHour {
		t.Fatalf("%d codes sent in the hour, want exactly %d", n, mailPerHour)
	}
	if n := h.count(`SELECT COUNT(*) FROM email_sends`); n != mailPerHour {
		t.Fatalf("%d email_sends rows, want %d", n, mailPerHour)
	}
	// Exactly one open code, and it's the one that was sent last.
	h.expect(h.do("POST", "/api/auth/verify-email", "", map[string]any{"email": email, "code": h.lastCode(email)}), 200, "")
}

// A sliding refresh racing a sign-out never brings the session back.
func TestConcurrentRefreshAndSignOut(t *testing.T) {
	h := concurrentHarness(t)
	for round := 0; round < 5; round++ {
		email := fmt.Sprintf("rider%d@example.com", round)
		s := h.signUp(email)
		h.clock.Advance(24 * 24 * time.Hour) // under 7 days left: every resolve refreshes
		together(parallel, func(i int) {
			if i == 0 {
				h.doFrom("198.51.100.1", "POST", "/api/auth/sign-out", s, map[string]any{})
				return
			}
			h.doFrom("198.51.100.1", "GET", "/api/me", s, nil)
		})
		if n := h.count(`SELECT COUNT(*) FROM sessions WHERE user_id = $1`, h.userID(email)); n != 0 {
			t.Fatalf("round %d: %d sessions left after sign-out", round, n)
		}
		h.expect(h.do("GET", "/api/content", s, nil), 401, "unauthenticated")
	}
}
