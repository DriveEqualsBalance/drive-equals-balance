package neonauth_test

import (
	"context"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth/neonauthtest"
)

func newVerifier(iss *neonauthtest.TestIssuer) *neonauth.Verifier {
	return neonauth.NewVerifier(iss.URL(), nil, time.Now)
}

func goodClaims() neonauth.Claims {
	return neonauth.Claims{UserID: "u_1", SessionID: "s_1"}
}

func TestVerifyGoodToken(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	got, err := v.Verify(context.Background(), iss.Sign(goodClaims()))
	if err != nil {
		t.Fatal(err)
	}
	if got.UserID != "u_1" || got.SessionID != "s_1" {
		t.Fatalf("claims = %+v", got)
	}
	if got.Expires.IsZero() || got.IssuedAt.IsZero() {
		t.Fatalf("times not set: %+v", got)
	}
}

func TestVerifyRejects(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	expired := goodClaims()
	expired.Expires = time.Now().Add(-time.Second)
	good := iss.Sign(goodClaims())
	tampered := good[:len(good)-6] + "AAAAAA"
	// Swap the payload for another token's payload, keeping the signature.
	other := iss.Sign(neonauth.Claims{UserID: "u_2", SessionID: "s_1"})
	cases := map[string]string{
		"wrong iss":       iss.Sign(goodClaims(), neonauthtest.WithIssuer("https://evil.example")),
		"wrong aud":       iss.Sign(goodClaims(), neonauthtest.WithAudience("https://evil.example")),
		"expired":         iss.Sign(expired),
		"hs256 pubkey":    iss.Sign(goodClaims(), neonauthtest.WithAlg("HS256")),
		"alg none":        iss.Sign(goodClaims(), neonauthtest.WithAlg("none")),
		"missing sub":     iss.Sign(goodClaims(), neonauthtest.WithoutSub()),
		"tampered sig":    tampered,
		"spliced payload": splice(good, other),
		"garbage":         "not.a.jwt",
	}
	for name, tok := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := v.Verify(context.Background(), tok); err == nil {
				t.Fatal("expected error")
			}
		})
	}
}

func TestVerifySessionIDFallsBackToJTI(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	got, err := v.Verify(context.Background(), iss.Sign(goodClaims(), neonauthtest.WithJTIOnly()))
	if err != nil {
		t.Fatal(err)
	}
	if got.SessionID != "s_1" {
		t.Fatalf("SessionID = %q", got.SessionID)
	}
}

func TestVerifyUnknownKidRefetchesOnce(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	ctx := context.Background()
	if _, err := v.Verify(ctx, iss.Sign(goodClaims())); err != nil {
		t.Fatal(err)
	}
	if n := iss.Requests(); n != 1 {
		t.Fatalf("requests after first verify = %d", n)
	}
	iss.Rotate()
	if _, err := v.Verify(ctx, iss.Sign(goodClaims())); err != nil {
		t.Fatal(err)
	}
	if n := iss.Requests(); n != 2 {
		t.Fatalf("requests after rotate = %d, want 2", n)
	}
	for i := 0; i < 5; i++ {
		if _, err := v.Verify(ctx, iss.Sign(goodClaims(), neonauthtest.WithKid("garbage"))); err == nil {
			t.Fatal("garbage kid verified")
		}
	}
	// The rotate refetch used this minute's budget, so garbage kids add none.
	if n := iss.Requests(); n > 3 {
		t.Fatalf("requests after garbage kids = %d, want at most 3", n)
	}
}

func TestVerifyGarbageKidRefetchAllowedAfterMinute(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	clock := time.Now()
	v := neonauth.NewVerifier(iss.URL(), nil, func() time.Time { return clock })
	ctx := context.Background()
	bad := iss.Sign(goodClaims(), neonauthtest.WithKid("garbage"))
	_, _ = v.Verify(ctx, bad)
	_, _ = v.Verify(ctx, bad)
	before := iss.Requests()
	clock = clock.Add(61 * time.Second)
	_, _ = v.Verify(ctx, bad)
	if iss.Requests() != before+1 {
		t.Fatalf("expected one refetch after a minute, got %d", iss.Requests()-before)
	}
}

func TestVerifyDetachedJWS(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	ctx := context.Background()
	body := []byte(`{"event_type":"send.magic_link"}`)
	const ts = int64(1700000000000)
	sig, kid := iss.SignDetached(body, ts)
	input := neonauth.DetachedSigningInput(ts, body)
	if err := v.VerifyDetachedJWS(ctx, sig, kid, input); err != nil {
		t.Fatal(err)
	}
	bad := append([]byte{}, body...)
	bad[3] ^= 1
	badInput := neonauth.DetachedSigningInput(ts, bad)
	if err := v.VerifyDetachedJWS(ctx, sig, kid, badInput); err == nil {
		t.Fatal("changed body verified")
	}
	if err := v.VerifyDetachedJWS(ctx, sig, "nope", input); err == nil {
		t.Fatal("unknown kid verified")
	}
	if err := v.VerifyDetachedJWS(ctx, "a.b.c", kid, input); err == nil {
		t.Fatal("non-detached JWS verified")
	}
}

func splice(a, b string) string {
	pa, pb := parts(a), parts(b)
	return pa[0] + "." + pb[1] + "." + pa[2]
}

func parts(s string) [3]string {
	var out [3]string
	i := 0
	cur := 0
	for j := 0; j <= len(s); j++ {
		if j == len(s) || s[j] == '.' {
			out[cur] = s[i:j]
			cur++
			i = j + 1
			if cur == 3 {
				break
			}
		}
	}
	return out
}
