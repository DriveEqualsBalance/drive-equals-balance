package mail

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestResendSendsOneEmail(t *testing.T) {
	var got struct {
		From    string   `json:"from"`
		To      []string `json:"to"`
		Subject string   `json:"subject"`
		Text    string   `json:"text"`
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

	r := &Resend{APIKey: "re_test_key", From: "Drive Equals Balance <no-reply@example.com>", Endpoint: srv.URL}
	if err := r.Send(context.Background(), ResetLink("rider@example.com", "https://www.example.com/reset-password/#t=xyz")); err != nil {
		t.Fatal(err)
	}
	if auth != "Bearer re_test_key" || !strings.HasPrefix(ctype, "application/json") {
		t.Errorf("headers: auth=%q content-type=%q", auth, ctype)
	}
	if got.From != r.From || len(got.To) != 1 || got.To[0] != "rider@example.com" || got.Subject != "Reset your Drive Equals Balance password" {
		t.Errorf("payload %+v", got)
	}
	// The reset link is not in Body, so the text must carry it.
	if !strings.Contains(got.Text, "https://www.example.com/reset-password/#t=xyz") || !strings.Contains(got.Text, "within 30 minutes") {
		t.Errorf("text %q", got.Text)
	}
}

func TestResendReportsFailures(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnprocessableEntity)
		io.WriteString(w, `{"name":"validation_error","message":"The from address is not verified"}`)
	}))
	defer srv.Close()

	r := &Resend{APIKey: "re_secret_value", From: "x@example.com", Endpoint: srv.URL}
	err := r.Send(context.Background(), VerifyCode("rider@example.com", "123456"))
	if err == nil {
		t.Fatal("a 422 must be an error")
	}
	if !strings.Contains(err.Error(), "422") || !strings.Contains(err.Error(), "not verified") {
		t.Errorf("error %q should carry the status and Resend's message", err)
	}
	// Errors are logged: they must never carry the key, the address or the code.
	for _, secret := range []string{"re_secret_value", "rider@example.com", "123456"} {
		if strings.Contains(err.Error(), secret) {
			t.Errorf("error %q leaks %q", err, secret)
		}
	}
}

func TestMessageText(t *testing.T) {
	if got := VerifyCode("a@example.com", "654321").Text(); !strings.Contains(got, "654321") {
		t.Errorf("verify text %q has no code", got)
	}
	if got := PasswordChanged("a@example.com").Text(); got != PasswordChanged("a@example.com").Body {
		t.Errorf("plain message text %q", got)
	}
}
