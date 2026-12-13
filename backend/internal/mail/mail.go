// Package mail sends the account emails: Resend in shared environments, the console mailer in
// development and an in-memory one in tests, all behind Mailer.
package mail

import (
	"context"
	"fmt"
	"io"
	"sync"
)

// Kinds of email the server sends.
const (
	KindVerifyCode        = "verify_code"
	KindAlreadyRegistered = "already_registered"
	KindInviteOnly        = "invite_only"
	KindResetLink         = "reset_link"
	KindPasswordChanged   = "password_changed"
	KindAccountLocked     = "account_locked"
	KindAccountDeleted    = "account_deleted"
)

// Message is one email. Code and Link are set for the kinds that carry them.
type Message struct {
	To      string
	Kind    string
	Subject string
	Code    string
	Link    string
	Body    string
}

// Text is the plain-text body to send: Body, then the link on its own line when there is one.
func (m Message) Text() string {
	if m.Link == "" {
		return m.Body
	}
	return m.Body + "\n\n" + m.Link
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
	_, err := fmt.Fprintf(c.W, "%s\n[dev-mail]   %s\n", line, m.Body)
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
