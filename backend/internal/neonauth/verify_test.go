package neonauth_test

import (
	"context"
	"sync"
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
	if got.UserID != "u_1" || got.SessionID != "" {
		t.Fatalf("claims = %+v (a Neon token has no sid, so SessionID is empty)", got)
	}
	if got.Expires.IsZero() || got.IssuedAt.IsZero() {
		t.Fatalf("times not set: %+v", got)
	}
}

func TestVerifyRejects(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	expired := goodClaims()
	expired.Expires = time.Now().Add(-10 * time.Second) // beyond the 5s leeway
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
		"no kid":          iss.Sign(goodClaims(), neonauthtest.WithoutKid()),
		"future nbf":      iss.Sign(goodClaims(), neonauthtest.WithNotBefore(time.Now().Add(time.Minute))),
	}
	for name, tok := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := v.Verify(context.Background(), tok); err == nil {
				t.Fatal("expected error")
			}
		})
	}
}

func TestVerifySessionIDFromSID(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	v := newVerifier(iss)
	got, err := v.Verify(context.Background(), iss.Sign(goodClaims(), neonauthtest.WithSID()))
	if err != nil {
		t.Fatal(err)
	}
	if got.SessionID != "s_1" {
		t.Fatalf("SessionID = %q", got.SessionID)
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
	if n := iss.Requests(); n != 2 {
		t.Fatalf("requests after garbage kids = %d, want exactly 2", n)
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

func TestVerifyFailsClosedOnBadJWKS(t *testing.T) {
	cases := map[string]struct {
		status int
		body   string
	}{
		"500":           {500, "boom"},
		"invalid json":  {200, "{not json"},
		"empty keys":    {200, `{"keys":[]}`},
		"EC key only":   {200, `{"keys":[{"kty":"EC","crv":"P-256","kid":"test-key-1","x":"AA","y":"AA"}]}`},
		"X25519 only":   {200, `{"keys":[{"kty":"OKP","crv":"X25519","kid":"test-key-1","x":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}]}`},
		"short ed25519": {200, `{"keys":[{"kty":"OKP","crv":"Ed25519","kid":"test-key-1","x":"AA"}]}`},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			iss := neonauthtest.NewTestIssuer(t)
			tok := iss.Sign(goodClaims())
			iss.ServeRaw(c.status, c.body)
			v := newVerifier(iss)
			if _, err := v.Verify(context.Background(), tok); err == nil {
				t.Fatal("expected error")
			}
			// Once the endpoint recovers and the backoff passes, it works again.
		})
	}
}

func TestVerifyConcurrentColdFailuresShareOneFetch(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	tok := iss.Sign(goodClaims())
	iss.ServeRaw(500, "boom")
	v := newVerifier(iss)
	var wg sync.WaitGroup
	errs := make([]error, 30)
	for i := range errs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = v.Verify(context.Background(), tok)
		}()
	}
	wg.Wait()
	for i, err := range errs {
		if err == nil {
			t.Fatalf("call %d verified", i)
		}
	}
	if n := iss.Requests(); n != 1 {
		t.Fatalf("requests = %d, want 1", n)
	}
}

func TestVerifyColdBackoffThenRecovers(t *testing.T) {
	iss := neonauthtest.NewTestIssuer(t)
	tok := iss.Sign(goodClaims())
	clock := time.Now()
	v := neonauth.NewVerifier(iss.URL(), nil, func() time.Time { return clock })
	iss.ServeRaw(500, "boom")
	if _, err := v.Verify(context.Background(), tok); err == nil {
		t.Fatal("expected error")
	}
	iss.ServeRaw(0, "")
	if _, err := v.Verify(context.Background(), tok); err == nil {
		t.Fatal("expected backoff error")
	}
	if iss.Requests() != 1 {
		t.Fatalf("requests = %d, want 1 during backoff", iss.Requests())
	}
	clock = clock.Add(6 * time.Second)
	if _, err := v.Verify(context.Background(), tok); err != nil {
		t.Fatal(err)
	}
}

func TestNewVerifierRejectsBadBaseURL(t *testing.T) {
	for _, u := range []string{"", "not a url", "example.com", "ftp://example.com", "https://", "/path"} {
		func() {
			defer func() {
				if recover() == nil {
					t.Errorf("NewVerifier(%q) did not panic", u)
				}
			}()
			neonauth.NewVerifier(u, nil, nil)
		}()
	}
}
