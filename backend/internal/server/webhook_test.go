package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth/neonauthtest"
)

const (
	// testLinkPath is the magic link's path and query on the harness's Neon Auth URL. The odd
	// escaping is kept as Neon sent it: the email must carry the original string.
	testLinkPath = "/magic-link/verify?token=tok-secret-123&callbackURL=%2Fmembers%2F&x=a%20b"
	testToken    = "tok-secret-123"
)

// link is the sign-in link Neon would send for this harness's branch.
func (h *harness) link() string { return h.iss.URL() + testLinkPath }

// hook is one webhook delivery: the raw body and the six Neon-Better-Auth-* headers' values.
type hook struct {
	body                []byte
	ts                  int64
	sig, kid, typ, id   string
	attempt             string
	omitHeader          string // a header to leave out
	contentType, origin string
}

// signedHook builds a delivery of event type typ with id, signed now by the harness's Neon branch.
// payload is the envelope's user and event_data.
func (h *harness) signedHook(typ, id string, user, data map[string]any) hook {
	h.t.Helper()
	now := h.clock.Now()
	body, err := json.Marshal(map[string]any{
		"event_id": id, "event_type": typ, "timestamp": now.UTC().Format(time.RFC3339),
		"context": map[string]any{}, "user": user, "event_data": data,
	})
	if err != nil {
		h.t.Fatal(err)
	}
	return h.sign(hook{body: body, typ: typ, id: id}, now.UnixMilli())
}

// sign (re)signs hk's body at ts with the harness's issuer.
func (h *harness) sign(hk hook, ts int64) hook {
	hk.ts = ts
	hk.sig, hk.kid = h.iss.SignDetached(hk.body, ts)
	return hk
}

// magicLink is a send.magic_link delivery for email.
func (h *harness) magicLink(id, email, linkType string) hook {
	return h.signedHook("send.magic_link", id, map[string]any{"email": email},
		map[string]any{"link_type": linkType, "link_url": h.link(), "token": testToken,
			"expires_at": h.clock.Now().Add(15 * time.Minute).UTC().Format(time.RFC3339Nano),
			"ip_address": "198.51.100.7", "user_agent": "test"})
}

// beforeCreate is a user.before_create delivery for email.
func (h *harness) beforeCreate(id, email string) hook {
	return h.signedHook("user.before_create", id, map[string]any{"email": email, "name": "New Rider"},
		map[string]any{"auth_provider": "email", "ip_address": "198.51.100.7"})
}

// send posts hk to /api/webhooks/neon through the full middleware, as Neon does: no Origin
// header, Content-Type application/json, no Authorization.
func (h *harness) send(hk hook) resp {
	req := httptest.NewRequest("POST", "http://localhost:8080/api/webhooks/neon", bytes.NewReader(hk.body))
	req.RemoteAddr = "203.0.113.50:40000"
	ct := hk.contentType
	if ct == "" {
		ct = "application/json"
	}
	req.Header.Set("Content-Type", ct)
	if hk.origin != "" {
		req.Header.Set("Origin", hk.origin)
	}
	attempt := hk.attempt
	if attempt == "" {
		attempt = "1"
	}
	for k, v := range map[string]string{
		"Neon-Better-Auth-Signature":        hk.sig,
		"Neon-Better-Auth-Signature-Kid":    hk.kid,
		"Neon-Better-Auth-Timestamp":        strconv.FormatInt(hk.ts, 10),
		"Neon-Better-Auth-Event-Type":       hk.typ,
		"Neon-Better-Auth-Event-Id":         hk.id,
		"Neon-Better-Auth-Delivery-Attempt": attempt,
	} {
		if k != hk.omitHeader {
			req.Header.Set(k, v)
		}
	}
	rec := httptest.NewRecorder()
	h.h.ServeHTTP(rec, req)
	out := resp{ResponseRecorder: rec, body: map[string]any{}}
	_ = json.Unmarshal(rec.Body.Bytes(), &out.body)
	return out
}

// noSecrets fails if a response body carries the link, its token or the address.
func noSecrets(t *testing.T, what string, r resp, email string) {
	t.Helper()
	for _, s := range []string{testLinkPath, testToken, email} {
		if s != "" && strings.Contains(r.Body.String(), s) {
			t.Errorf("%s: response %q leaks %q", what, r.Body, s)
		}
	}
}

// captureLog sends the standard logger to a buffer for the rest of the test.
func captureLog(t *testing.T) *lockedBuffer {
	t.Helper()
	buf := &lockedBuffer{}
	prev, flags := log.Writer(), log.Flags()
	log.SetOutput(buf)
	t.Cleanup(func() { log.SetOutput(prev); log.SetFlags(flags) })
	return buf
}

type lockedBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (l *lockedBuffer) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.b.Write(p)
}

func (l *lockedBuffer) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.b.String()
}

// A valid send.magic_link sends one branded sign-in email with the link; the same event id
// delivered again (Neon retries, up to three attempts) sends nothing more (Review Focus 2).
func TestWebhookMagicLinkSendsOnce(t *testing.T) {
	h := newHarness(t)
	logs := captureLog(t)
	email := "Rider@Example.com"
	hk := h.magicLink("evt-1", email, "sign-in")
	r := h.send(hk)
	h.expect(r, 200, "")
	noSecrets(t, "first delivery", r, email)
	m, ok := h.mail.Last(email, mail.KindSignInLink)
	if !ok || h.mail.Count(email, mail.KindSignInLink) != 1 {
		t.Fatalf("sign-in emails: %+v", h.mail.All())
	}
	if m.Link != h.link() || m.Subject != "Your sign-in link for Drive Equals Balance" || !strings.Contains(m.Text(), "expires in 15 minutes") {
		t.Errorf("email %+v", m)
	}
	// Resend's Idempotency-Key is the Neon event id, so even a send repeated after an abandoned
	// claim delivers one email (final review M7).
	if m.IdempotencyKey != "evt-1" {
		t.Errorf("IdempotencyKey = %q, want the event id", m.IdempotencyKey)
	}
	for i, attempt := range []string{"2", "3"} {
		again := hk
		again.attempt = attempt
		h.expect(h.send(again), 200, "")
		if n := h.mail.Count(email, mail.KindSignInLink); n != 1 {
			t.Fatalf("delivery %d: %d sign-in emails, want 1", i+2, n)
		}
	}
	// The signature covers the timestamp, so a replay is re-signed by Neon at a later time: still one.
	h.clock.Advance(time.Minute)
	h.expect(h.send(h.sign(hk, h.clock.Now().UnixMilli())), 200, "")
	if n := h.mail.Count(email, mail.KindSignInLink); n != 1 {
		t.Fatalf("re-signed replay: %d sign-in emails, want 1", n)
	}
	// Logs name the event, never the link, token or address.
	if !strings.Contains(logs.String(), "evt-1") {
		t.Errorf("log has no event id: %q", logs)
	}
	for _, s := range []string{testLinkPath, testToken, email, strings.ToLower(email)} {
		if strings.Contains(logs.String(), s) {
			t.Errorf("log leaks %q: %q", s, logs)
		}
	}

	// Ten deliveries of a new event id at once send exactly one email. Each is answered 200
	// (sent, or already sent) or 503 (another delivery was still sending: Neon retries). Then a
	// later delivery is a 200 that sends nothing. Run with -race.
	other := "second@example.com"
	hk2 := h.magicLink("evt-2", other, "sign-in")
	var wg sync.WaitGroup
	codes := make(chan int, 10)
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); codes <- h.send(hk2).Code }()
	}
	wg.Wait()
	close(codes)
	ok200 := 0
	for c := range codes {
		switch c {
		case 200:
			ok200++
		case 503:
		default:
			t.Errorf("concurrent delivery = %d, want 200 or 503", c)
		}
	}
	if ok200 == 0 {
		t.Error("no concurrent delivery got 200")
	}
	h.expect(h.send(hk2), 200, "")
	if n := h.mail.Count(other, mail.KindSignInLink); n != 1 {
		t.Fatalf("concurrent deliveries sent %d emails, want 1", n)
	}
}

// Anything not signed by this branch, stale, tampered with or of an unexpected type is refused
// before anything is recorded or sent, and the response never carries the link.
func TestWebhookRejects(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	other := neonauthtest.NewTestIssuer(t)
	now := h.clock.Now()

	good := h.magicLink("evt-good", email, "sign-in")
	foreign := good
	foreign.sig, foreign.kid = other.SignDetached(good.body, good.ts)
	tampered := good
	tampered.body = bytes.Replace(good.body, []byte("rider@example.com"), []byte("victim@example.com"), 1)
	linkHook := func(id, link string) hook {
		return h.signedHook("send.magic_link", id, map[string]any{"email": email},
			map[string]any{"link_type": "sign-in", "link_url": link, "token": testToken})
	}
	otherHost := linkHook("evt-otherhost", "http://evil.example"+testLinkPath)
	userinfo := linkHook("evt-userinfo", strings.Replace(h.link(), "://", "://user@", 1))
	stale := h.sign(good, now.Add(-6*time.Minute).UnixMilli())
	future := h.sign(good, now.Add(6*time.Minute).UnixMilli())
	badTS := good
	badTS.ts = 0
	wrongID := good
	wrongID.id = "evt-other" // header and envelope disagree
	wrongType := good
	wrongType.typ = "user.before_create"
	unknown := h.signedHook("user.created", "evt-unknown", map[string]any{"email": email}, map[string]any{})
	badLink := h.signedHook("send.magic_link", "evt-badlink", map[string]any{"email": email},
		map[string]any{"link_type": "sign-in", "link_url": "javascript:alert(1)", "token": testToken})
	noEmail := h.signedHook("send.magic_link", "evt-noemail", map[string]any{},
		map[string]any{"link_type": "sign-in", "link_url": h.link(), "token": testToken})
	notJSON := h.sign(hook{body: []byte(`not json ` + h.link()), typ: "send.magic_link", id: "evt-notjson"}, now.UnixMilli())
	tooBig := h.sign(hook{body: []byte(`{"x":"` + strings.Repeat("a", 70<<10) + `"}`), typ: "send.magic_link", id: "evt-big"}, now.UnixMilli())

	cases := []struct {
		name string
		hk   hook
		want int
	}{
		{"another branch's key", foreign, 401},
		{"body changed after signing", tampered, 401},
		{"timestamp 6 minutes old", stale, 401},
		{"timestamp 6 minutes ahead", future, 401},
		{"timestamp not set", badTS, 401},
		{"no signature", func() hook { x := good; x.omitHeader = "Neon-Better-Auth-Signature"; return x }(), 401},
		{"no kid", func() hook { x := good; x.omitHeader = "Neon-Better-Auth-Signature-Kid"; return x }(), 401},
		{"no timestamp", func() hook { x := good; x.omitHeader = "Neon-Better-Auth-Timestamp"; return x }(), 401},
		{"no event id", func() hook { x := good; x.omitHeader = "Neon-Better-Auth-Event-Id"; return x }(), 400},
		{"no event type", func() hook { x := good; x.omitHeader = "Neon-Better-Auth-Event-Type"; return x }(), 400},
		{"event id differs from the body's", wrongID, 400},
		{"event type differs from the body's", wrongType, 400},
		{"unknown event type", unknown, 400},
		{"link is not http(s)", badLink, 400},
		{"link on another host", otherHost, 400},
		{"link with userinfo", userinfo, 400},
		{"no address", noEmail, 400},
		{"body is not JSON", notJSON, 400},
		{"body over 64 KiB", tooBig, 400},
		{"foreign Origin", func() hook { x := good; x.origin = "http://evil.example"; return x }(), 403},
	}
	for _, c := range cases {
		r := h.send(c.hk)
		if r.Code != c.want {
			t.Errorf("%s = %d %s, want %d", c.name, r.Code, r.Body, c.want)
		}
		noSecrets(t, c.name, r, email)
	}
	if n := len(h.mail.All()); n != 0 {
		t.Errorf("rejected deliveries sent %d emails", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM webhook_event`); n != 0 {
		t.Errorf("rejected deliveries recorded %d event ids", n)
	}
	// The untouched delivery still works afterwards.
	h.expect(h.send(good), 200, "")
	if h.mail.Count(email, mail.KindSignInLink) != 1 {
		t.Error("the good delivery sent no email")
	}

	// Without NEON_AUTH_BASE_URL there is no verifier: every delivery is refused (fail closed).
	h2 := newHarness(t, func(c *config.Config) { c.NeonAuthBaseURL = "" })
	h2.iss = h.iss
	r := h2.send(h2.magicLink("evt-noverifier", email, "sign-in"))
	if r.Code != 401 || len(h2.mail.All()) != 0 {
		t.Errorf("no verifier = %d %s, %d emails; want 401 and none", r.Code, r.Body, len(h2.mail.All()))
	}
}

// failingMailer fails while fail is set, else records like mail.Memory.
type failingMailer struct {
	mail.Memory
	mu   sync.Mutex
	fail bool
}

func (f *failingMailer) setFail(v bool) { f.mu.Lock(); f.fail = v; f.mu.Unlock() }

func (f *failingMailer) Send(ctx context.Context, m mail.Message) error {
	f.mu.Lock()
	fail := f.fail
	f.mu.Unlock()
	if fail {
		return errors.New("resend: 503 unavailable: try later")
	}
	return f.Memory.Send(ctx, m)
}

// When the mailer fails the webhook answers 503, so Neon retries, and forgets the event id, so the
// retry can send. The log names the event, never the link.
func TestWebhookMailerDown(t *testing.T) {
	h := newHarness(t)
	fm := &failingMailer{fail: true}
	h.s.mailer = fm
	logs := captureLog(t)
	email := "rider@example.com"
	hk := h.magicLink("evt-down", email, "sign-in")
	r := h.send(hk)
	h.expect(r, 503, "unavailable")
	noSecrets(t, "mailer down", r, email)
	if !strings.Contains(logs.String(), "evt-down") || !strings.Contains(logs.String(), "send.magic_link") {
		t.Errorf("log lacks the event id or type: %q", logs)
	}
	for _, s := range []string{testLinkPath, testToken, email} {
		if strings.Contains(logs.String(), s) {
			t.Errorf("log leaks %q: %q", s, logs)
		}
	}
	if n := h.count(`SELECT COUNT(*) FROM webhook_event WHERE id = 'evt-down'`); n != 0 {
		t.Fatalf("a failed send left its event id recorded")
	}
	fm.setFail(false)
	retry := hk
	retry.attempt = "2"
	h.expect(h.send(retry), 200, "")
	if n := fm.Count(email, mail.KindSignInLink); n != 1 {
		t.Fatalf("retry after recovery sent %d emails, want 1", n)
	}
	h.expect(h.send(retry), 200, "")
	if n := fm.Count(email, mail.KindSignInLink); n != 1 {
		t.Fatalf("a third delivery sent again (%d emails)", n)
	}
}

// The per-address quota applies: over it, the webhook answers 200 (Neon would otherwise retry)
// and sends nothing.
func TestWebhookQuota(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	for i := 0; i < mailPerHour; i++ {
		h.quotaSend(email)
	}
	r := h.send(h.magicLink("evt-quota", email, "sign-in"))
	h.expect(r, 200, "")
	noSecrets(t, "over quota", r, email)
	if n := h.mail.Count(email, mail.KindSignInLink); n != 0 {
		t.Fatalf("over quota sent %d emails", n)
	}
	// The quota is per address, case-insensitively.
	h.expect(h.send(h.magicLink("evt-quota-2", "RIDER@example.com", "sign-in")), 200, "")
	if n := len(h.mail.All()); n != mailPerHour {
		t.Fatalf("over quota (other case) sent: %d emails in all, want %d", n, mailPerHour)
	}
	h.clock.Advance(time.Hour + time.Second)
	h.expect(h.send(h.magicLink("evt-quota-3", email, "sign-in")), 200, "")
	if n := h.mail.Count(email, mail.KindSignInLink); n != 1 {
		t.Fatalf("after the hour: %d sign-in emails, want 1", n)
	}
}

// Link types: sign-in and email-verification send the link; forget-password (no passwords here)
// is acknowledged and ignored.
func TestWebhookLinkTypes(t *testing.T) {
	h := newHarness(t)
	h.expect(h.send(h.magicLink("evt-verify", "a@example.com", "email-verification")), 200, "")
	if h.mail.Count("a@example.com", mail.KindSignInLink) != 1 {
		t.Error("email-verification link not sent")
	}
	h.expect(h.send(h.magicLink("evt-forget", "b@example.com", "forget-password")), 200, "")
	h.expect(h.send(h.magicLink("evt-odd", "c@example.com", "something-new")), 200, "")
	if n := len(h.mail.All()); n != 1 {
		t.Errorf("%d emails, want only the verification one", n)
	}
}

// R6: in invite mode, a sign-in link for an address that is neither a Neon user nor invited gets
// the invite-only email instead (same 200), so nobody is sent a link that would fail later.
func TestWebhookMagicLinkInviteMode(t *testing.T) {
	h := newHarness(t, func(c *config.Config) { c.SignupMode = "invite" })
	if err := h.s.Invite(context.Background(), "Friend@Example.com"); err != nil {
		t.Fatal(err)
	}
	h.neonUser(t, "Member@Example.com") // an existing user, invited or not

	for i, c := range []struct {
		email, kind string
	}{
		{"stranger@example.com", mail.KindInviteOnly},
		{"friend@example.com", mail.KindSignInLink},
		{"FRIEND@example.com", mail.KindSignInLink},
		{"member@example.com", mail.KindSignInLink},
	} {
		r := h.send(h.magicLink("evt-inv-"+strconv.Itoa(i), c.email, "sign-in"))
		h.expect(r, 200, "")
		noSecrets(t, c.email, r, c.email)
		if h.mail.Count(c.email, c.kind) != 1 || len(h.mail.All()) != i+1 {
			t.Errorf("%s: want one %s email; all: %+v", c.email, c.kind, h.mail.All())
		}
	}
	if m, _ := h.mail.Last("stranger@example.com", mail.KindInviteOnly); strings.Contains(m.Text(), testToken) {
		t.Error("the invite-only email carries the link")
	}

	// In open mode the same stranger gets the link.
	o := newHarness(t)
	o.expect(o.send(o.magicLink("evt-open", "stranger@example.com", "sign-in")), 200, "")
	if o.mail.Count("stranger@example.com", mail.KindSignInLink) != 1 {
		t.Error("open mode: stranger got no sign-in link")
	}
}

// user.before_create: invite mode allows invited addresses only, with Neon's response shape;
// open mode allows everyone.
func TestBeforeCreateInvite(t *testing.T) {
	h := newHarness(t, func(c *config.Config) { c.SignupMode = "invite" })
	if err := h.s.Invite(context.Background(), "friend@example.com"); err != nil {
		t.Fatal(err)
	}
	r := h.send(h.beforeCreate("evt-bc-1", "Friend@Example.com"))
	h.expect(r, 200, "")
	if got := strings.TrimSpace(r.Body.String()); got != `{"allowed":true}` {
		t.Errorf("invited: %s", got)
	}
	r = h.send(h.beforeCreate("evt-bc-2", "stranger@example.com"))
	h.expect(r, 200, "")
	if got := strings.TrimSpace(r.Body.String()); got != `{"allowed":false,"error_code":"INVITE_ONLY","error_message":"Sign-up is invite-only for now."}` {
		t.Errorf("not invited: %s", got)
	}
	noSecrets(t, "before_create", r, "stranger@example.com")
	// A retry of the same event gets the same answer (no dedupe for a decision).
	if got := strings.TrimSpace(h.send(h.beforeCreate("evt-bc-1", "Friend@Example.com")).Body.String()); got != `{"allowed":true}` {
		t.Errorf("retried invited: %s", got)
	}
	// No address: rejected, not allowed by default.
	r = h.send(h.signedHook("user.before_create", "evt-bc-3", map[string]any{}, map[string]any{}))
	if r.body["allowed"] != false {
		t.Errorf("no address: %s", r.Body)
	}
	if len(h.mail.All()) != 0 {
		t.Error("before_create sent email")
	}

	o := newHarness(t)
	r = o.send(o.beforeCreate("evt-bc-open", "stranger@example.com"))
	if strings.TrimSpace(r.Body.String()) != `{"allowed":true}` {
		t.Errorf("open mode: %s", r.Body)
	}
}

// blockingMailer blocks each send until release is closed (or ctx ends), then fails while fail is
// set. entered gets a value when a send starts.
type blockingMailer struct {
	mail.Memory
	entered chan struct{}
	release chan struct{}
	mu      sync.Mutex
	fail    bool
}

func (b *blockingMailer) Send(ctx context.Context, m mail.Message) error {
	b.mu.Lock()
	fail, release := b.fail, b.release
	b.mu.Unlock()
	if release != nil {
		select {
		case b.entered <- struct{}{}:
		default:
		}
		select {
		case <-release:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	if fail {
		return errors.New("resend: 500 internal_server_error")
	}
	return b.Memory.Send(ctx, m)
}

// A slow send that then fails must not leave the member with no email: a second delivery that
// arrives while the first is still sending gets 503 (so Neon keeps retrying), not a 200
// "duplicate"; after the failure, the next delivery sends exactly one email.
func TestWebhookSlowSendThenFail(t *testing.T) {
	h := newHarness(t)
	bm := &blockingMailer{entered: make(chan struct{}, 1), release: make(chan struct{}), fail: true}
	h.s.mailer = bm
	email := "rider@example.com"
	hk := h.magicLink("evt-slow", email, "sign-in")

	first := make(chan int, 1)
	go func() { first <- h.send(hk).Code }()
	<-bm.entered // attempt 1 is sending (Neon has given up on it)

	second := hk
	second.attempt = "2"
	if r := h.send(second); r.Code != 503 {
		t.Fatalf("delivery while the first is still sending = %d %s, want 503", r.Code, r.Body)
	}
	close(bm.release) // now attempt 1's send fails
	if c := <-first; c != 503 {
		t.Fatalf("the failed first delivery = %d, want 503", c)
	}
	bm.mu.Lock()
	bm.fail, bm.release = false, nil
	bm.mu.Unlock()
	third := hk
	third.attempt = "3"
	h.expect(h.send(third), 200, "")
	if n := bm.Count(email, mail.KindSignInLink); n != 1 {
		t.Fatalf("after the failure: %d emails, want exactly 1", n)
	}
	h.expect(h.send(third), 200, "")
	if n := bm.Count(email, mail.KindSignInLink); n != 1 {
		t.Fatalf("a delivery after success sent again (%d emails)", n)
	}
}

// The webhook bounds its own send (under Neon's 5 s per-attempt timeout): a mailer that never
// answers gives 503 within the bound, and the event is released for Neon's retry.
func TestWebhookSendTimeout(t *testing.T) {
	h := newHarness(t)
	if webhookSendTimeout != 4*time.Second {
		t.Errorf("webhookSendTimeout = %v, want 4s", webhookSendTimeout)
	}
	h.s.webhookSendTimeout = 200 * time.Millisecond
	bm := &blockingMailer{entered: make(chan struct{}, 1), release: make(chan struct{})}
	h.s.mailer = bm
	unstick := time.AfterFunc(5*time.Second, func() { close(bm.release) }) // so a missing bound fails, not hangs
	defer unstick.Stop()
	start := time.Now()
	r := h.send(h.magicLink("evt-timeout", "rider@example.com", "sign-in"))
	if r.Code != 503 || time.Since(start) > 3*time.Second {
		t.Fatalf("stalled mailer = %d after %v, want 503 within the bound", r.Code, time.Since(start))
	}
	if n := h.count(`SELECT COUNT(*) FROM webhook_event WHERE id = 'evt-timeout'`); n != 0 {
		t.Error("a timed-out send left its event claimed")
	}
}

// A pending row older than 30 seconds was abandoned (the process died mid-send): the next delivery
// takes it over and sends. A younger pending row is still someone's: 503, nothing sent.
func TestWebhookPendingTakeover(t *testing.T) {
	h := newHarness(t)
	now := h.clock.Now()
	h.exec(`INSERT INTO webhook_event (id, received_at, state) VALUES ('evt-dead', $1, 'pending'), ('evt-busy', $2, 'pending')`,
		now.Add(-31*time.Second), now.Add(-10*time.Second))
	h.expect(h.send(h.magicLink("evt-busy", "busy@example.com", "sign-in")), 503, "unavailable")
	if n := len(h.mail.All()); n != 0 {
		t.Fatalf("a busy pending event sent %d emails", n)
	}
	h.expect(h.send(h.magicLink("evt-dead", "dead@example.com", "sign-in")), 200, "")
	if n := h.mail.Count("dead@example.com", mail.KindSignInLink); n != 1 {
		t.Fatalf("abandoned event: %d emails, want 1", n)
	}
	if n := h.count(`SELECT COUNT(*) FROM webhook_event WHERE id = 'evt-dead' AND state = 'sent'`); n != 1 {
		t.Error("taken-over event not marked sent")
	}
	h.expect(h.send(h.magicLink("evt-dead", "dead@example.com", "sign-in")), 200, "")
	if n := h.mail.Count("dead@example.com", mail.KindSignInLink); n != 1 {
		t.Fatalf("sent event sent again (%d)", n)
	}
}

// Resend's error text is passed on verbatim and may contain the recipient: the webhook's log
// must not.
func TestWebhookResendErrorNotLoggedWithAddress(t *testing.T) {
	h := newHarness(t)
	email := "rider@example.com"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnprocessableEntity)
		io.WriteString(w, `{"name":"validation_error","message":"Invalid `+"`to`"+` field: Rider@Example.com is not allowed"}`)
	}))
	defer srv.Close()
	h.s.mailer = &mail.Resend{APIKey: "re_test", From: "x@example.com", Endpoint: srv.URL}
	logs := captureLog(t)
	h.expect(h.send(h.magicLink("evt-resend", email, "sign-in")), 503, "unavailable")
	if !strings.Contains(logs.String(), "422") {
		t.Errorf("log lacks the status: %q", logs)
	}
	if l := strings.ToLower(logs.String()); strings.Contains(l, email) || strings.Contains(l, testToken) {
		t.Errorf("log leaks the address or token: %q", logs)
	}
}
