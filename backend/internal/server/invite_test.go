package server

import (
	"context"
	"testing"
)

// Inviting an address that is already on the list is a no-op, not an error (the old
// INSERT … ON CONFLICT DO NOTHING).
func TestInviteIsIdempotent(t *testing.T) {
	h := newHarness(t)
	for i := 0; i < 2; i++ {
		if err := h.s.Invite(context.Background(), "Friend@Example.com"); err != nil {
			t.Fatalf("invite #%d: %v", i+1, err)
		}
	}
	if n := h.count(`SELECT COUNT(*) FROM invites WHERE email_norm = 'friend@example.com'`); n != 1 {
		t.Fatalf("%d invite rows, want 1", n)
	}
}
