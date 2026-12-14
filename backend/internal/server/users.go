package server

import (
	"context"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/entitlement"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/user"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/content"
)

type userRow struct {
	ID         string
	Email      string
	EmailNorm  string
	Name       *string
	VerifiedAt *time.Time
	CreatedAt  time.Time
}

func (u *userRow) verified() bool { return u.VerifiedAt != nil }

func (u *userRow) JSON() api.User {
	var name *string
	if u.Name != nil {
		n := *u.Name
		name = &n
	}
	return api.User{ID: u.ID, Email: u.Email, Name: name, EmailVerified: u.verified(), CreatedAt: api.Time(u.CreatedAt)}
}

// toUserRow converts a loaded user; not found is (nil, nil).
func toUserRow(u *ent.User, err error) (*userRow, error) {
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &userRow{ID: u.ID, Email: u.Email, EmailNorm: u.EmailNorm, Name: u.Name, VerifiedAt: u.EmailVerifiedAt, CreatedAt: u.CreatedAt}, nil
}

// userByID loads a user by id (the Neon Auth user id); nil if there is none yet.
func (s *Server) userByID(ctx context.Context, c *ent.Client, id string) (*userRow, error) {
	return toUserRow(c.User.Query().Where(user.ID(id)).Only(ctx))
}

// activeTiers lists the user's tiers whose entitlement is active now.
func (s *Server) activeTiers(ctx context.Context, userID string) ([]string, error) {
	now := s.now()
	all, err := s.ent.Entitlement.Query().
		Where(
			entitlement.UserID(userID),
			entitlement.StartsAtLTE(now),
			entitlement.Or(entitlement.EndsAtIsNil(), entitlement.EndsAtGT(now)),
		).
		Unique(true).
		Order(ent.Asc(entitlement.FieldTier)).
		Select(entitlement.FieldTier).
		Strings(ctx)
	if err != nil {
		return nil, err
	}
	tiers := []string{}
	for _, t := range all {
		if content.Rank(t) > 0 {
			tiers = append(tiers, t)
		}
	}
	return tiers, nil
}

// normEmail validates an address and returns it trimmed (for display) and lower-cased (for lookup).
func normEmail(in string) (display, norm string, ok bool) {
	display = strings.TrimSpace(in)
	if display == "" || len(display) > 254 || strings.ContainsFunc(display, unicode.IsSpace) {
		return "", "", false
	}
	addr, err := mail.ParseAddress(display)
	if err != nil || addr.Name != "" || addr.Address != display {
		return "", "", false
	}
	at := strings.LastIndex(display, "@")
	if at < 1 || !strings.Contains(display[at+1:], ".") || strings.HasSuffix(display, ".") {
		return "", "", false
	}
	return display, strings.ToLower(display), true
}

// cleanName validates a display name: trimmed, empty means none (nil), at most 80 code points,
// no control characters.
func cleanName(in *string) (*string, bool) {
	if in == nil {
		return nil, true
	}
	n := strings.TrimSpace(*in)
	if n == "" {
		return nil, true
	}
	if !utf8.ValidString(n) || utf8.RuneCountInString(n) > 80 || strings.ContainsFunc(n, unicode.IsControl) {
		return nil, false
	}
	return &n, true
}
