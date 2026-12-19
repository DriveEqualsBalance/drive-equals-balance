// Package neonauth verifies Neon Auth (managed Better Auth) EdDSA JWTs and
// webhook signatures against the branch's JWKS.
package neonauth

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

var b64 = base64.RawURLEncoding.Strict()

// Claims is the identity Go takes from a verified Neon JWT.
type Claims struct {
	UserID    string // sub
	SessionID string // sid, falling back to jti; empty for real Neon tokens (they carry neither)
	IssuedAt  time.Time
	Expires   time.Time
}

// Verifier checks tokens against one Neon branch.
type Verifier struct {
	origin string
	jwks   *jwksCache
	now    func() time.Time
}

// NewVerifier pins iss and aud to the origin (scheme://host[:port]) of baseURL
// and reads keys from baseURL/.well-known/jwks.json. A nil client or now use
// defaults. It panics if baseURL is not an http(s) URL with a host, because an
// empty issuer would silently disable iss/aud pinning.
func NewVerifier(baseURL string, client *http.Client, now func() time.Time) *Verifier {
	if client == nil {
		client = &http.Client{Timeout: fetchTimeout}
	}
	if now == nil {
		now = time.Now
	}
	u, err := url.Parse(baseURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		panic(fmt.Sprintf("neonauth: invalid base URL %q", baseURL))
	}
	origin := u.Scheme + "://" + u.Host
	return &Verifier{
		origin: origin,
		now:    now,
		jwks: &jwksCache{
			url:    strings.TrimRight(baseURL, "/") + "/.well-known/jwks.json",
			client: client,
			now:    now,
		},
	}
}

// Verify validates token (EdDSA only, iss and aud equal to this branch's
// origin, exp required; exp, nbf and iat are checked with 5s of leeway for clock skew)
// and returns its claims. SessionID is empty for real Neon tokens, which carry no sid or jti.
func (v *Verifier) Verify(ctx context.Context, token string) (Claims, error) {
	var mc jwt.MapClaims
	_, err := jwt.NewParser(
		jwt.WithValidMethods([]string{"EdDSA"}),
		jwt.WithIssuer(v.origin),
		jwt.WithAudience(v.origin),
		jwt.WithExpirationRequired(),
		jwt.WithTimeFunc(v.now),
		jwt.WithLeeway(5*time.Second),
	).ParseWithClaims(token, &mc, func(t *jwt.Token) (any, error) {
		kid, _ := t.Header["kid"].(string)
		if kid == "" {
			return nil, errors.New("missing kid")
		}
		return v.jwks.key(ctx, kid)
	})
	if err != nil {
		return Claims{}, fmt.Errorf("verify token: %w", err)
	}
	sub, _ := mc["sub"].(string)
	if sub == "" {
		return Claims{}, errors.New("verify token: missing sub")
	}
	sid, _ := mc["sid"].(string)
	if sid == "" {
		sid, _ = mc["jti"].(string)
	}
	c := Claims{UserID: sub, SessionID: sid}
	if t, err := mc.GetIssuedAt(); err == nil && t != nil {
		c.IssuedAt = t.Time
	}
	if t, err := mc.GetExpirationTime(); err == nil && t != nil {
		c.Expires = t.Time
	}
	return c, nil
}

// DetachedSigningInput builds the inner payload Neon signs for a webhook:
// the Neon-Better-Auth-Timestamp value (Unix ms), a ".", and the base64url of
// the raw request body.
func DetachedSigningInput(ts int64, body []byte) []byte {
	return []byte(fmt.Sprintf("%d.%s", ts, b64.EncodeToString(body)))
}

// VerifyDetachedJWS verifies a Neon webhook signature. sigHeader is the
// Neon-Better-Auth-Signature value ("header..signature", empty payload part),
// kid is Neon-Better-Auth-Signature-Kid, and signingInput is the bytes
// timestamp + "." + base64url(rawBody) (see DetachedSigningInput). The JWS
// payload is base64url(signingInput), so the signed string is
// header + "." + base64url(signingInput). Timestamp freshness and event-id
// deduplication are the caller's job.
func (v *Verifier) VerifyDetachedJWS(ctx context.Context, sigHeader, kid string, signingInput []byte) error {
	parts := strings.Split(sigHeader, ".")
	if len(parts) != 3 || parts[1] != "" || parts[0] == "" || parts[2] == "" {
		return errors.New("signature is not a detached JWS")
	}
	rawHdr, err := b64.DecodeString(parts[0])
	if err != nil {
		return errors.New("bad JWS header")
	}
	var hdr struct {
		Alg  string          `json:"alg"`
		Kid  *string         `json:"kid"`
		Crit json.RawMessage `json:"crit"`
		B64  *bool           `json:"b64"`
	}
	if err := json.NewDecoder(bytes.NewReader(rawHdr)).Decode(&hdr); err != nil || hdr.Alg != "EdDSA" {
		return errors.New("JWS alg must be EdDSA")
	}
	if hdr.Kid != nil && *hdr.Kid != kid {
		return errors.New("JWS header kid does not match signature kid")
	}
	if hdr.Crit != nil || hdr.B64 != nil {
		return errors.New("JWS crit and b64 headers are not supported")
	}
	sig, err := b64.DecodeString(parts[2])
	if err != nil {
		return errors.New("bad JWS signature encoding")
	}
	key, err := v.jwks.key(ctx, kid)
	if err != nil {
		return err
	}
	signed := parts[0] + "." + b64.EncodeToString(signingInput)
	if !ed25519.Verify(key, []byte(signed), sig) {
		return errors.New("invalid signature")
	}
	return nil
}
