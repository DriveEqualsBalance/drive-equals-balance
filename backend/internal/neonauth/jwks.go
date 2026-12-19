package neonauth

import (
	"context"
	"crypto/ed25519"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"
)

const (
	fetchTimeout    = 5 * time.Second
	refetchInterval = time.Minute
	coldBackoff     = 5 * time.Second
)

// jwksCache holds the branch's Ed25519 keys by kid.
//
// Fetch budgets, all counted per attempt whether it succeeded or failed:
//   - no keys yet: at most one attempt per coldBackoff, so a down or broken
//     JWKS endpoint is not hammered on every request;
//   - keys loaded, unknown kid: at most one refetch per refetchInterval. The
//     budget is shared by garbage kids and legitimately rotated kids, so a
//     rotated key can take up to a minute to be picked up after a garbage kid
//     has used the budget; that is accepted to keep the endpoint safe.
//
// Concurrent misses share one in-flight fetch, and no lock is held during
// network I/O, so known-kid verifications never wait on a fetch.
type jwksCache struct {
	url    string
	client *http.Client
	now    func() time.Time

	mu          sync.RWMutex
	keys        map[string]ed25519.PublicKey
	lastCold    time.Time // last attempt while keys == nil
	hasCold     bool
	lastMiss    time.Time // last unknown-kid refetch
	hasMiss     bool
	inflight    *fetchCall
	lastFetchEr error
}

type fetchCall struct{ done chan struct{} }

func (c *jwksCache) lookup(kid string) (ed25519.PublicKey, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	k, ok := c.keys[kid]
	return k, ok
}

func (c *jwksCache) key(ctx context.Context, kid string) (ed25519.PublicKey, error) {
	if k, ok := c.lookup(kid); ok {
		return k, nil
	}
	c.mu.Lock()
	if k, ok := c.keys[kid]; ok {
		c.mu.Unlock()
		return k, nil
	}
	call := c.inflight
	leader := false
	if call == nil {
		now := c.now()
		if c.keys == nil {
			if c.hasCold && now.Sub(c.lastCold) < coldBackoff {
				err := c.lastFetchEr
				c.mu.Unlock()
				return nil, fmt.Errorf("jwks unavailable: %w", orUnknown(err))
			}
			c.hasCold, c.lastCold = true, now
		} else {
			if c.hasMiss && now.Sub(c.lastMiss) < refetchInterval {
				c.mu.Unlock()
				return nil, fmt.Errorf("unknown key id %q", kid)
			}
			c.hasMiss, c.lastMiss = true, now
		}
		call = &fetchCall{done: make(chan struct{})}
		c.inflight = call
		leader = true
	}
	c.mu.Unlock()

	if leader {
		// Detach from the caller's cancellation so waiters sharing this fetch
		// are not failed by one client hanging up; fetch applies its own timeout.
		keys, err := c.fetch(context.WithoutCancel(ctx))
		c.mu.Lock()
		if err == nil {
			c.keys = keys
		}
		c.lastFetchEr = err
		c.inflight = nil
		c.mu.Unlock()
		close(call.done)
	} else {
		select {
		case <-call.done:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	if k, ok := c.lookup(kid); ok {
		return k, nil
	}
	c.mu.RLock()
	err := c.lastFetchEr
	c.mu.RUnlock()
	if err != nil {
		return nil, fmt.Errorf("jwks unavailable: %w", err)
	}
	return nil, fmt.Errorf("unknown key id %q", kid)
}

func orUnknown(err error) error {
	if err == nil {
		return errors.New("no keys loaded")
	}
	return err
}

func (c *jwksCache) fetch(ctx context.Context) (map[string]ed25519.PublicKey, error) {
	ctx, cancel := context.WithTimeout(ctx, fetchTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch jwks: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("fetch jwks: status %d", resp.StatusCode)
	}
	var doc struct {
		Keys []struct {
			Kty string `json:"kty"`
			Crv string `json:"crv"`
			Kid string `json:"kid"`
			X   string `json:"x"`
		} `json:"keys"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&doc); err != nil {
		return nil, fmt.Errorf("decode jwks: %w", err)
	}
	keys := map[string]ed25519.PublicKey{}
	for _, k := range doc.Keys {
		if k.Kty != "OKP" || k.Crv != "Ed25519" || k.Kid == "" {
			continue
		}
		raw, err := b64.DecodeString(k.X)
		if err != nil || len(raw) != ed25519.PublicKeySize {
			continue
		}
		keys[k.Kid] = ed25519.PublicKey(raw)
	}
	if len(keys) == 0 {
		return nil, errors.New("jwks has no usable Ed25519 keys")
	}
	return keys, nil
}
