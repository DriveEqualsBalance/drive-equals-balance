package api

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"time"
)

// MaxBodyBytes caps every request body. Our largest body is a password change.
const MaxBodyBytes = 16 << 10

// WriteJSON writes body as JSON with the given status. Cache-Control: no-store is already set by
// the security middleware; it is set again here so handlers used outside the router behave the same.
func WriteJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

// WriteError writes {"error": code} plus any extra fields.
func WriteError(w http.ResponseWriter, status int, code string, extra map[string]any) {
	body := map[string]any{"error": code}
	for k, v := range extra {
		body[k] = v
	}
	WriteJSON(w, status, body)
}

// NoContent writes 204.
func NoContent(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}

// Error helpers for the contract's error codes (members-api.md §1).

func InvalidRequest(w http.ResponseWriter) {
	WriteError(w, http.StatusBadRequest, "invalid_request", nil)
}

func InvalidToken(w http.ResponseWriter) {
	WriteError(w, http.StatusBadRequest, "invalid_token", nil)
}

func WeakPassword(w http.ResponseWriter, reasons []string, minLength int) {
	WriteError(w, http.StatusBadRequest, "weak_password", map[string]any{"reasons": reasons, "minLength": minLength})
}

func Unauthenticated(w http.ResponseWriter) {
	WriteError(w, http.StatusUnauthorized, "unauthenticated", nil)
}

func InvalidCredentials(w http.ResponseWriter) {
	WriteError(w, http.StatusUnauthorized, "invalid_credentials", nil)
}

func EmailNotVerified(w http.ResponseWriter) {
	WriteError(w, http.StatusForbidden, "email_not_verified", nil)
}

func Forbidden(w http.ResponseWriter, requiredTier string) {
	WriteError(w, http.StatusForbidden, "forbidden", map[string]any{"requiredTier": requiredTier})
}

func ReauthRequired(w http.ResponseWriter) {
	WriteError(w, http.StatusForbidden, "reauth_required", map[string]any{"methods": []string{"password"}})
}

func BadOrigin(w http.ResponseWriter) {
	WriteError(w, http.StatusForbidden, "bad_origin", nil)
}

func SignupClosed(w http.ResponseWriter) {
	WriteError(w, http.StatusForbidden, "signup_closed", nil)
}

func NotFound(w http.ResponseWriter) {
	WriteError(w, http.StatusNotFound, "not_found", nil)
}

func UnsupportedMediaType(w http.ResponseWriter) {
	WriteError(w, http.StatusUnsupportedMediaType, "unsupported_media_type", nil)
}

// RateLimited writes 429 with Retry-After in whole seconds (at least 1).
func RateLimited(w http.ResponseWriter, retryAfter time.Duration) {
	secs := int((retryAfter + time.Second - 1) / time.Second)
	if secs < 1 {
		secs = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(secs))
	WriteError(w, http.StatusTooManyRequests, "rate_limited", nil)
}

func Unavailable(w http.ResponseWriter) {
	WriteError(w, http.StatusServiceUnavailable, "unavailable", nil)
}

func InternalError(w http.ResponseWriter) {
	WriteError(w, http.StatusInternalServerError, "internal", nil)
}

// DecodeJSON reads a JSON object body into dst. On failure it writes 400 invalid_request and
// returns false. Unknown fields are ignored. An empty body is invalid.
func DecodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		InvalidRequest(w)
		return false
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		InvalidRequest(w) // trailing data after the object
		return false
	}
	return true
}

// isJSON reports whether the Content-Type is application/json (parameters such as charset allowed).
func isJSON(ct string) bool {
	mt, _, err := mime.ParseMediaType(ct)
	return err == nil && mt == "application/json"
}
