package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"time"
)

// ResendEndpoint is Resend's API base URL.
const ResendEndpoint = "https://api.resend.com"

// Resend sends through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// From must be an address on a domain verified in Resend.
type Resend struct {
	APIKey      string
	From        string
	Origin      string       // PUBLIC_ORIGIN, for links in the HTML layout
	AssetOrigin string       // MAIL_ASSET_ORIGIN, for the logo; Origin when empty
	Endpoint    string       // defaults to ResendEndpoint; tests point it at a local server
	Client      *http.Client // defaults to a client with a 10s timeout
}

var defaultResendClient = &http.Client{Timeout: 10 * time.Second}

// Send implements Mailer. Errors carry the HTTP status and Resend's error name and message, with
// anything shaped like an address redacted, and never the key or message content, because the
// caller logs them.
func (r *Resend) Send(ctx context.Context, m Message) error {
	html, err := m.HTML(r.Origin, r.AssetOrigin)
	if err != nil {
		return fmt.Errorf("resend: render %s: %w", m.Kind, err)
	}
	body, err := json.Marshal(struct {
		From    string   `json:"from"`
		To      []string `json:"to"`
		Subject string   `json:"subject"`
		Text    string   `json:"text"`
		HTML    string   `json:"html"`
	}{r.From, []string{m.To}, m.Subject, m.Text(), html})
	if err != nil {
		return err
	}
	endpoint := r.Endpoint
	if endpoint == "" {
		endpoint = ResendEndpoint
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint+"/emails", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+r.APIKey)
	req.Header.Set("Content-Type", "application/json")
	if m.IdempotencyKey != "" {
		req.Header.Set("Idempotency-Key", m.IdempotencyKey)
	}
	client := r.Client
	if client == nil {
		client = defaultResendClient
	}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("resend: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 == 2 {
		io.Copy(io.Discard, io.LimitReader(resp.Body, 4<<10))
		return nil
	}
	var e struct {
		Name    string `json:"name"`
		Message string `json:"message"`
	}
	json.NewDecoder(io.LimitReader(resp.Body, 4<<10)).Decode(&e)
	return fmt.Errorf("resend: %d %s: %s", resp.StatusCode, redact(e.Name), redact(e.Message))
}

// anyAddress matches anything shaped like an email address (any case), so Resend's text, which
// may quote the recipient, can be logged without it.
var anyAddress = regexp.MustCompile(`[^\s<>"'` + "`" + `,;:()\[\]]*@[^\s<>"'` + "`" + `,;:()\[\]]*`)

func redact(s string) string { return anyAddress.ReplaceAllString(s, "[address]") }
