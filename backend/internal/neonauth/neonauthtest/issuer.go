// Package neonauthtest is a fake Neon Auth issuer for tests: it serves a JWKS
// over httptest and signs tokens and webhook signatures with its key.
package neonauthtest

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
)

var b64 = base64.RawURLEncoding

// TestIssuer is a fake Neon Auth branch.
type TestIssuer struct {
	srv      *httptest.Server
	requests atomic.Int64

	mu  sync.Mutex
	kid string
	pub ed25519.PublicKey
	prv ed25519.PrivateKey
	n   int

	override *jwksOverride
}

type jwksOverride struct {
	status int
	body   string
}

// ServeRaw makes the JWKS endpoint return status and body instead of the real
// key set. Pass status 0 to restore normal behaviour.
func (i *TestIssuer) ServeRaw(status int, body string) {
	i.mu.Lock()
	defer i.mu.Unlock()
	if status == 0 {
		i.override = nil
		return
	}
	i.override = &jwksOverride{status, body}
}

type signOpts struct {
	iss, aud, alg, kid string
	noSub, jtiOnly     bool
	sid                bool
	noKid              bool
	nbf                time.Time
}

// Opt tweaks a signed token.
type Opt func(*signOpts)

func WithIssuer(s string) Opt   { return func(o *signOpts) { o.iss = s } }
func WithAudience(s string) Opt { return func(o *signOpts) { o.aud = s } }
func WithKid(s string) Opt      { return func(o *signOpts) { o.kid = s } }

// WithAlg sets the alg header: "HS256" (HMAC keyed with the public key bytes)
// or "none". Anything else is signed with EdDSA.
func WithAlg(s string) Opt { return func(o *signOpts) { o.alg = s } }

// WithoutKid omits the kid header.
func WithoutKid() Opt { return func(o *signOpts) { o.noKid = true } }

// WithNotBefore sets the nbf claim.
func WithNotBefore(t time.Time) Opt { return func(o *signOpts) { o.nbf = t } }

// WithoutSub drops the sub claim.
func WithoutSub() Opt { return func(o *signOpts) { o.noSub = true } }

// WithSID sends the session id as sid. Real Neon tokens carry neither sid nor jti (spike,
// Answers 1), so by default Sign sends neither and Claims.SessionID is ignored.
func WithSID() Opt { return func(o *signOpts) { o.sid = true } }

// WithJTIOnly sends the session id as jti (and no sid).
func WithJTIOnly() Opt { return func(o *signOpts) { o.jtiOnly = true } }

// NewTestIssuer starts the JWKS server; it is closed when t finishes.
func NewTestIssuer(t *testing.T) *TestIssuer {
	t.Helper()
	i := &TestIssuer{}
	i.Rotate()
	i.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/.well-known/jwks.json" {
			http.NotFound(w, r)
			return
		}
		i.requests.Add(1)
		i.mu.Lock()
		if ov := i.override; ov != nil {
			i.mu.Unlock()
			w.WriteHeader(ov.status)
			_, _ = w.Write([]byte(ov.body))
			return
		}
		jwk := map[string]string{"kty": "OKP", "crv": "Ed25519", "alg": "EdDSA", "use": "sig", "kid": i.kid, "x": b64.EncodeToString(i.pub)}
		i.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"keys": []any{jwk}})
	}))
	t.Cleanup(i.srv.Close)
	return i
}

// URL is the base URL; the JWKS is at URL()+"/.well-known/jwks.json".
func (i *TestIssuer) URL() string { return i.srv.URL }

// Requests counts JWKS fetches.
func (i *TestIssuer) Requests() int { return int(i.requests.Load()) }

// Rotate replaces the signing key with a new one under a new kid.
func (i *TestIssuer) Rotate() {
	pub, prv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		panic(err)
	}
	i.mu.Lock()
	defer i.mu.Unlock()
	i.n++
	i.kid = fmt.Sprintf("test-key-%d", i.n)
	i.pub, i.prv = pub, prv
}

// Sign issues a token for c. Zero IssuedAt/Expires default to now and now+1h.
func (i *TestIssuer) Sign(c neonauth.Claims, opts ...Opt) string {
	i.mu.Lock()
	kid, pub, prv := i.kid, i.pub, i.prv
	i.mu.Unlock()
	o := signOpts{iss: i.srv.URL, aud: i.srv.URL, kid: kid}
	for _, f := range opts {
		f(&o)
	}
	if c.IssuedAt.IsZero() {
		c.IssuedAt = time.Now()
	}
	if c.Expires.IsZero() {
		c.Expires = time.Now().Add(time.Hour)
	}
	m := jwt.MapClaims{"iss": o.iss, "aud": o.aud, "iat": c.IssuedAt.Unix(), "exp": c.Expires.Unix()}
	if !o.nbf.IsZero() {
		m["nbf"] = o.nbf.Unix()
	}
	if !o.noSub {
		m["sub"] = c.UserID
	}
	switch {
	case o.jtiOnly:
		m["jti"] = c.SessionID
	case o.sid:
		m["sid"] = c.SessionID
	}
	var (
		tok *jwt.Token
		key any
	)
	switch o.alg {
	case "HS256":
		tok, key = jwt.NewWithClaims(jwt.SigningMethodHS256, m), []byte(pub)
	case "none":
		tok, key = jwt.NewWithClaims(jwt.SigningMethodNone, m), jwt.UnsafeAllowNoneSignatureType
	default:
		tok, key = jwt.NewWithClaims(jwt.SigningMethodEdDSA, m), prv
	}
	if o.noKid {
		delete(tok.Header, "kid")
	} else {
		tok.Header["kid"] = o.kid
	}
	s, err := tok.SignedString(key)
	if err != nil {
		panic(err)
	}
	return s
}

// SignDetached signs a webhook as Neon does and returns the value of the
// Neon-Better-Auth-Signature header and the Neon-Better-Auth-Signature-Kid
// header. ts is the Neon-Better-Auth-Timestamp value (Unix milliseconds). The
// matching verifier input is neonauth.DetachedSigningInput(ts, body).
func (i *TestIssuer) SignDetached(body []byte, ts int64) (sig, kid string) {
	i.mu.Lock()
	kid, prv := i.kid, i.prv
	i.mu.Unlock()
	hdr, _ := json.Marshal(map[string]string{"alg": "EdDSA", "kid": kid})
	h := b64.EncodeToString(hdr)
	input := h + "." + b64.EncodeToString(neonauth.DetachedSigningInput(ts, body))
	s := ed25519.Sign(prv, []byte(input))
	return h + ".." + b64.EncodeToString(s), kid
}
