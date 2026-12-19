package mail

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestResendSendsOneEmail(t *testing.T) {
	var got struct {
		From    string   `json:"from"`
		To      []string `json:"to"`
		Subject string   `json:"subject"`
		Text    string   `json:"text"`
		HTML    string   `json:"html"`
	}
	var auth, ctype string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/emails" {
			t.Errorf("request %s %s", r.Method, r.URL.Path)
		}
		auth, ctype = r.Header.Get("Authorization"), r.Header.Get("Content-Type")
		if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
			t.Errorf("body: %v", err)
		}
		w.WriteHeader(http.StatusOK)
		io.WriteString(w, `{"id":"abc"}`)
	}))
	defer srv.Close()

	r := &Resend{APIKey: "re_test_key", From: "Drive Equals Balance <no-reply@example.com>", Origin: "https://www.example.com", Endpoint: srv.URL}
	if err := r.Send(context.Background(), SignInLinkExpiring("rider@example.com", "https://auth.example.com/magic-link/verify?token=xyz", 15*time.Minute)); err != nil {
		t.Fatal(err)
	}
	if auth != "Bearer re_test_key" || !strings.HasPrefix(ctype, "application/json") {
		t.Errorf("headers: auth=%q content-type=%q", auth, ctype)
	}
	if got.From != r.From || len(got.To) != 1 || got.To[0] != "rider@example.com" || got.Subject != "Your sign-in link for Drive Equals Balance" {
		t.Errorf("payload %+v", got)
	}
	if !strings.Contains(got.Text, "https://auth.example.com/magic-link/verify?token=xyz") || !strings.Contains(got.Text, "expires in 15 minutes") {
		t.Errorf("text %q", got.Text)
	}
	if !strings.Contains(got.HTML, `href="https://auth.example.com/magic-link/verify?token=xyz"`) || !strings.Contains(got.HTML, "https://www.example.com/apple-touch-icon.png") {
		t.Errorf("html has no button link or logo: %s", got.HTML)
	}
}

func TestResendReportsFailures(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnprocessableEntity)
		io.WriteString(w, `{"name":"validation_error","message":"The from address is not verified"}`)
	}))
	defer srv.Close()

	r := &Resend{APIKey: "re_secret_value", From: "x@example.com", Endpoint: srv.URL}
	err := r.Send(context.Background(), SignInLink("rider@example.com", "https://auth.example.com/magic-link/verify?token=123456"))
	if err == nil {
		t.Fatal("a 422 must be an error")
	}
	if !strings.Contains(err.Error(), "422") || !strings.Contains(err.Error(), "not verified") {
		t.Errorf("error %q should carry the status and Resend's message", err)
	}
	// Errors are logged: they must never carry the key, the address or the link's token.
	for _, secret := range []string{"re_secret_value", "rider@example.com", "123456"} {
		if strings.Contains(err.Error(), secret) {
			t.Errorf("error %q leaks %q", err, secret)
		}
	}
}

// Resend's message may quote the recipient; the error (which callers log) must not carry it, in
// any case, while keeping the status and error name.
func TestResendErrorRedactsAddresses(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnprocessableEntity)
		io.WriteString(w, `{"name":"validation_error","message":"Invalid to: Rider.Name+tag@Example.co.uk and other@example.com rejected"}`)
	}))
	defer srv.Close()
	r := &Resend{APIKey: "k", From: "x@example.com", Endpoint: srv.URL}
	err := r.Send(context.Background(), SignInLink("rider.name+tag@example.co.uk", "https://auth.example.com/v?token=t"))
	if err == nil {
		t.Fatal("want an error")
	}
	msg := strings.ToLower(err.Error())
	if strings.Contains(msg, "@") || strings.Contains(msg, "rider.name") || strings.Contains(msg, "other@") {
		t.Errorf("error %q carries an address", err)
	}
	if !strings.Contains(msg, "422") || !strings.Contains(msg, "validation_error") {
		t.Errorf("error %q lacks the status or name", err)
	}
}

// A message's IdempotencyKey goes to Resend as the Idempotency-Key header; without one, none is sent.
func TestResendIdempotencyKey(t *testing.T) {
	var keys []string
	var present []bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, ok := r.Header["Idempotency-Key"]
		keys, present = append(keys, r.Header.Get("Idempotency-Key")), append(present, ok)
		w.WriteHeader(http.StatusOK)
		io.WriteString(w, `{"id":"abc"}`)
	}))
	defer srv.Close()
	r := &Resend{APIKey: "re_test_key", From: "no-reply@example.com", Origin: "https://www.example.com", Endpoint: srv.URL}
	m := SignInLink("rider@example.com", "https://auth.example.com/magic-link/verify?token=xyz")
	m.IdempotencyKey = "evt-123"
	if err := r.Send(context.Background(), m); err != nil {
		t.Fatal(err)
	}
	if err := r.Send(context.Background(), AccountDeleted("rider@example.com")); err != nil {
		t.Fatal(err)
	}
	if len(keys) != 2 || keys[0] != "evt-123" || !present[0] || present[1] {
		t.Fatalf("Idempotency-Key headers %q (present %v), want evt-123 then none", keys, present)
	}
}
