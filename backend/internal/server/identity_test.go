package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/config"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth/neonauthtest"
)

// identityServer is a Server pinned to iss's branch. Resolve needs no database.
func identityServer(t *testing.T, iss *neonauthtest.TestIssuer, now time.Time) *Server {
	t.Helper()
	cfg, err := config.Load(func(k string) string {
		if k == "NEON_AUTH_BASE_URL" {
			return iss.URL()
		}
		return ""
	})
	if err != nil {
		t.Fatal(err)
	}
	return New(Options{Config: cfg, Now: func() time.Time { return now }})
}

func resolveWith(s *Server, setup func(r *http.Request)) *http.Request {
	r := httptest.NewRequest("GET", "http://localhost:8080/api/me", nil)
	setup(r)
	return r
}

func TestIdentityFromBearerToken(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	s := identityServer(t, iss, now)
	signedIn := now.Add(-3 * time.Minute)
	tok := iss.Sign(neonauth.Claims{UserID: "neon-user-1", SessionID: "neon-sess-1", IssuedAt: signedIn, Expires: now.Add(time.Hour)})

	for _, scheme := range []string{"Bearer", "bearer", "BEARER"} {
		r := resolveWith(s, func(r *http.Request) { r.Header.Set("Authorization", scheme+" "+tok) })
		p := s.Resolve(httptest.NewRecorder(), r)
		if p == nil {
			t.Fatalf("%s token: nil principal", scheme)
		}
		if p.UserID != "neon-user-1" || p.SessionID != "" || !p.SignedInAt.Equal(signedIn) {
			t.Fatalf("%s token: principal %+v", scheme, p)
		}
	}
}

// Real Neon tokens carry neither sid nor jti (spike, Answers 1): the user id alone is the
// identity. A sid, when present, is carried through.
func TestIdentityWithoutSessionID(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	s := identityServer(t, iss, now)
	claims := neonauth.Claims{UserID: "neon-user-1", SessionID: "neon-sess-1", IssuedAt: now, Expires: now.Add(time.Hour)}
	for name, tc := range map[string]struct {
		tok     string
		wantSID string
	}{
		"neither sid nor jti": {iss.Sign(claims), ""},
		"sid":                 {iss.Sign(claims, neonauthtest.WithSID()), "neon-sess-1"},
		"jti only":            {iss.Sign(claims, neonauthtest.WithJTIOnly()), "neon-sess-1"},
	} {
		r := resolveWith(s, func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+tc.tok) })
		p := s.Resolve(httptest.NewRecorder(), r)
		if p == nil {
			t.Errorf("%s: nil principal, want neon-user-1", name)
			continue
		}
		if p.UserID != "neon-user-1" || p.SessionID != tc.wantSID {
			t.Errorf("%s: principal %+v", name, p)
		}
	}
}

func TestIdentityRejects(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	other := neonauthtest.NewTestIssuer(t) // another Neon branch (a preview token sent to production)
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	s := identityServer(t, iss, now)
	claims := neonauth.Claims{UserID: "neon-user-1", SessionID: "neon-sess-1", IssuedAt: now, Expires: now.Add(time.Hour)}
	good := iss.Sign(claims)
	expired := iss.Sign(neonauth.Claims{UserID: "u", SessionID: "s", IssuedAt: now.Add(-2 * time.Hour), Expires: now.Add(-time.Hour)})

	cases := map[string]func(r *http.Request){
		"no header":           func(r *http.Request) {},
		"empty header":        func(r *http.Request) { r.Header.Set("Authorization", "") },
		"Basic":               func(r *http.Request) { r.Header.Set("Authorization", "Basic "+good) },
		"no scheme":           func(r *http.Request) { r.Header.Set("Authorization", good) },
		"Bearer only":         func(r *http.Request) { r.Header.Set("Authorization", "Bearer") },
		"Bearer and a space":  func(r *http.Request) { r.Header.Set("Authorization", "Bearer ") },
		"two tokens":          func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+good+" "+good) },
		"two spaces":          func(r *http.Request) { r.Header.Set("Authorization", "Bearer  "+good) },
		"comma-joined tokens": func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+good+", Bearer "+good) },
		"two header values": func(r *http.Request) {
			r.Header.Add("Authorization", "Bearer "+good)
			r.Header.Add("Authorization", "Bearer "+good)
		},
		"garbage token": func(r *http.Request) { r.Header.Set("Authorization", "Bearer not-a-jwt") },
		"expired":       func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+expired) },
		"other branch": func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer "+other.Sign(claims))
		},
		"other branch claiming our iss and aud": func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer "+other.Sign(claims, neonauthtest.WithIssuer(iss.URL()), neonauthtest.WithAudience(iss.URL())))
		},
		"our key, other branch's iss and aud": func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer "+iss.Sign(claims, neonauthtest.WithIssuer(other.URL()), neonauthtest.WithAudience(other.URL())))
		},
		"empty sub": func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer "+iss.Sign(neonauth.Claims{UserID: "", SessionID: "neon-sess-1", IssuedAt: now, Expires: now.Add(time.Hour)}))
		},
		"no sub": func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer "+iss.Sign(claims, neonauthtest.WithoutSub()))
		},
		"deb_session cookie alone": func(r *http.Request) {
			r.AddCookie(&http.Cookie{Name: "deb_session", Value: "a-live-looking-session-token"})
		},
		"token in a cookie": func(r *http.Request) {
			r.AddCookie(&http.Cookie{Name: "deb_session", Value: good})
		},
	}
	for name, setup := range cases {
		rec := httptest.NewRecorder()
		if p := s.Resolve(rec, resolveWith(s, setup)); p != nil {
			t.Errorf("%s: principal %+v, want nil", name, p)
		}
		if len(rec.Header().Values("Set-Cookie")) != 0 {
			t.Errorf("%s: Resolve wrote cookies %v", name, rec.Header().Values("Set-Cookie"))
		}
	}
}

// migrate, seed and invite build a Server without NEON_AUTH_BASE_URL. That must not panic, and
// such a server trusts no token at all (fail closed).
func TestIdentityWithoutBaseURLFailsClosed(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	cfg, err := config.Load(func(string) string { return "" })
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	s := New(Options{Config: cfg, Now: func() time.Time { return now }})
	tok := iss.Sign(neonauth.Claims{UserID: "u", SessionID: "s", IssuedAt: now, Expires: now.Add(time.Hour)})
	r := resolveWith(s, func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+tok) })
	if p := s.Resolve(httptest.NewRecorder(), r); p != nil {
		t.Fatalf("principal %+v without a verifier", p)
	}
}
