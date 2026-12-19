// Package mail sends the account emails: Resend in shared environments, the console mailer in
// development and an in-memory one in tests, all behind Mailer.
package mail

import (
	"context"
	"fmt"
	"io"
	"strings"
	"sync"
)

// Kinds of email the server sends.
const (
	KindSignInLink     = "sign_in_link"
	KindInviteOnly     = "invite_only"
	KindAccountDeleted = "account_deleted"
)

// Message is one email, as parts: the HTML (see HTML) and the plain text (Text) are both built
// from them, so the two can't drift apart. Link is the button's target; Code, Link and Links are
// set for the kinds that carry them.
type Message struct {
	To      string
	Kind    string
	Subject string
	Heading string
	Paras   []string // body paragraphs, before the code or button
	Code    string   // shown large, in its own box
	Link    string   // the button's URL
	Button  string   // the button's label
	Links   []Link   // secondary text links, after the button
	Note    string   // small print at the end

	// IdempotencyKey, if set, is sent to Resend as Idempotency-Key, so a repeated send with the
	// same key delivers one email (the Neon event id for webhook sends). Not part of the email.
	IdempotencyKey string
}

// Link is a secondary text link.
type Link struct{ Text, URL string }

// Text is the plain-text version: the paragraphs, then the code, button link, links and note.
func (m Message) Text() string {
	parts := append([]string(nil), m.Paras...)
	if m.Code != "" {
		parts = append(parts, "Your code: "+m.Code)
	}
	if m.Link != "" {
		parts = append(parts, m.Button+": "+m.Link)
	}
	for _, l := range m.Links {
		parts = append(parts, l.Text+": "+l.URL)
	}
	if m.Note != "" {
		parts = append(parts, m.Note)
	}
	return strings.Join(parts, "\n\n")
}

// Mailer sends a message.
type Mailer interface {
	Send(ctx context.Context, m Message) error
}

// Console prints each message as one [dev-mail] line (plus the body) for local development.
type Console struct {
	mu sync.Mutex
	W  io.Writer
}

// Send implements Mailer.
func (c *Console) Send(_ context.Context, m Message) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	line := fmt.Sprintf("[dev-mail] to=%s kind=%s subject=%q", m.To, m.Kind, m.Subject)
	if m.Code != "" {
		line += " code=" + m.Code
	}
	if m.Link != "" {
		line += " link=" + m.Link
	}
	body := strings.ReplaceAll(m.Text(), "\n\n", "\n[dev-mail]   ")
	_, err := fmt.Fprintf(c.W, "%s\n[dev-mail]   %s\n", line, body)
	return err
}

// Memory records messages for tests.
type Memory struct {
	mu   sync.Mutex
	msgs []Message
}

// Send implements Mailer.
func (m *Memory) Send(_ context.Context, msg Message) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.msgs = append(m.msgs, msg)
	return nil
}

// All returns a copy of every message sent so far.
func (m *Memory) All() []Message {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]Message(nil), m.msgs...)
}

// Last returns the most recent message to the address with the given kind.
func (m *Memory) Last(to, kind string) (Message, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := len(m.msgs) - 1; i >= 0; i-- {
		if m.msgs[i].To == to && m.msgs[i].Kind == kind {
			return m.msgs[i], true
		}
	}
	return Message{}, false
}

// Count returns how many messages of a kind went to an address.
func (m *Memory) Count(to, kind string) int {
	m.mu.Lock()
	defer m.mu.Unlock()
	n := 0
	for _, msg := range m.msgs {
		if msg.To == to && msg.Kind == kind {
			n++
		}
	}
	return n
}
