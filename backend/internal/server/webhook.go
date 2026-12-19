package server

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/invite"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/webhookevent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/mail"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
)

// Neon Auth's webhook protocol, as documented in Neon's webhooks guide
// (https://neon.com/docs/auth/guides/webhooks, read 2026-12-14). Everything this file relies on
// from that page is here, in one place:
//
//   - Six headers on every delivery (the older X-Neon-* copies are deprecated and ignored here).
//   - The signature is a detached EdDSA JWS over timestamp + "." + base64url(raw body), checked
//     against the branch's JWKS (neonauth.Verifier.VerifyDetachedJWS). The guide recommends
//     refusing timestamps more than 5 minutes off and deduplicating on the event id.
//   - The body is an envelope: event_id, event_type, timestamp, context, user (an allowlist that
//     includes email) and event_data.
//   - send.magic_link (blocking): event_data has link_type ("sign-in", "email-verification" or
//     "forget-password"), link_url, token, expires_at (ISO 8601), ip_address, user_agent. Any 2xx
//     means delivered (the body is ignored); a 5xx, 429 or 408 is retried, up to 3 attempts in all
//     with no backoff and a 15 s budget; other 4xx are not retried.
//   - user.before_create (blocking, fail-closed): answer 2xx with {"allowed": true}, or
//     {"allowed": false, "error_message": "…" (≤ 500 chars), "error_code": "…"}. A failed or
//     invalid response rejects the sign-up.
//   - Responses must stay under 10 KB.
const (
	hdrSignature    = "Neon-Better-Auth-Signature"     // detached JWS, "header..signature"
	hdrSignatureKid = "Neon-Better-Auth-Signature-Kid" // JWKS key id
	hdrTimestamp    = "Neon-Better-Auth-Timestamp"     // Unix milliseconds
	hdrEventType    = "Neon-Better-Auth-Event-Type"
	hdrEventID      = "Neon-Better-Auth-Event-Id"

	eventSendMagicLink    = "send.magic_link"
	eventUserBeforeCreate = "user.before_create"

	linkTypeSignIn            = "sign-in"
	linkTypeEmailVerification = "email-verification"

	webhookMaxSkew = 5 * time.Minute // the guide's replay window for the timestamp

	// webhookSendTimeout bounds the email send, under Neon's default 5 s per-attempt timeout, so
	// our answer (503 on failure) reaches Neon before it gives up on the attempt.
	webhookSendTimeout = 4 * time.Second
	// webhookAbandoned is how long a pending event may stay claimed before another delivery may
	// take it over (the claiming process died mid-send). Far above webhookSendTimeout.
	webhookAbandoned = 30 * time.Second
)

// beforeCreateResponse is the user.before_create answer.
type beforeCreateResponse struct {
	Allowed      bool   `json:"allowed"`
	ErrorCode    string `json:"error_code,omitempty"`
	ErrorMessage string `json:"error_message,omitempty"`
}

var (
	beforeCreateAllow  = beforeCreateResponse{Allowed: true}
	beforeCreateReject = beforeCreateResponse{Allowed: false, ErrorCode: "INVITE_ONLY", ErrorMessage: "Sign-up is invite-only for now."}
)

// webhookEnvelope is the part of a delivery's body we read.
type webhookEnvelope struct {
	EventID   string `json:"event_id"`
	EventType string `json:"event_type"`
	User      struct {
		Email string `json:"email"`
	} `json:"user"`
	EventData struct {
		Email     string `json:"email"` // not in the guide; read only if user.email is absent
		LinkType  string `json:"link_type"`
		LinkURL   string `json:"link_url"`
		ExpiresAt string `json:"expires_at"`
	} `json:"event_data"`
}

// email is the delivery's address: user.email, else event_data.email.
func (e *webhookEnvelope) email() string {
	if e.User.Email != "" {
		return e.User.Email
	}
	return e.EventData.Email
}

// invalidSignature is the answer to a delivery we can't authenticate. It is 401 like
// unauthenticated, with its own code so it is never mistaken for the unknown-route answer.
func invalidSignature(w http.ResponseWriter) {
	api.WriteError(w, http.StatusUnauthorized, "invalid_signature", nil)
}

// NeonWebhook is POST /api/webhooks/neon: Neon Auth's webhooks for this branch. It reads the raw
// body (at most api.WebhookMaxBodyBytes), verifies the signature and timestamp before parsing
// anything, then dispatches on the event type. Without a verifier (NEON_AUTH_BASE_URL unset) it
// refuses everything. Logs carry the event id and type only: never the link, token or address.
func (s *Server) NeonWebhook(w http.ResponseWriter, r *http.Request) {
	if s.verifier == nil {
		invalidSignature(w)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, api.WebhookMaxBodyBytes))
	if err != nil {
		api.InvalidRequest(w)
		return
	}
	sig, kid := r.Header.Get(hdrSignature), r.Header.Get(hdrSignatureKid)
	ts, err := strconv.ParseInt(r.Header.Get(hdrTimestamp), 10, 64)
	if sig == "" || kid == "" || err != nil || ts <= 0 {
		invalidSignature(w)
		return
	}
	if skew := s.now().Sub(time.UnixMilli(ts)); skew > webhookMaxSkew || skew < -webhookMaxSkew {
		invalidSignature(w)
		return
	}
	if err := s.verifier.VerifyDetachedJWS(r.Context(), sig, kid, neonauth.DetachedSigningInput(ts, body)); err != nil {
		log.Printf("neon webhook: signature rejected: %v", err)
		invalidSignature(w)
		return
	}

	// Signed by our branch from here on.
	id, typ := r.Header.Get(hdrEventID), r.Header.Get(hdrEventType)
	var ev webhookEnvelope
	if id == "" || typ == "" || len(id) > 200 || json.Unmarshal(body, &ev) != nil ||
		(ev.EventID != "" && ev.EventID != id) || (ev.EventType != "" && ev.EventType != typ) {
		log.Printf("neon webhook %.200q %.100q: malformed delivery", id, typ)
		api.InvalidRequest(w)
		return
	}
	switch typ {
	case eventSendMagicLink:
		s.magicLinkWebhook(w, r, id, &ev)
	case eventUserBeforeCreate:
		s.beforeCreateWebhook(w, r, id, &ev)
	default:
		log.Printf("neon webhook %q %.100q: event type not handled", id, typ)
		api.InvalidRequest(w)
	}
}

// magicLinkWebhook sends Neon's link in our branded email, once per event id, through the
// per-address quota. Before sending, the delivery claims the event id (claimWebhookEvent): only
// the claimant sends, so concurrent or repeated deliveries send one email. A delivery that finds
// the event still being sent gets 503, so Neon keeps retrying until the outcome is known; one that
// finds it sent gets 200. If sending fails (or takes over webhookSendTimeout) the claim is
// dropped and the answer is 503, so Neon's retry can send. Over the quota, or for a link type we
// don't send, the answer is 200 so Neon doesn't retry. In invite mode a sign-in link for an address that is neither a Neon user
// nor invited is replaced by the invite-only email (R6): nobody gets a link that would fail at
// user.before_create, and the caller sees the same response either way.
func (s *Server) magicLinkWebhook(w http.ResponseWriter, r *http.Request, id string, ev *webhookEnvelope) {
	ctx := context.WithoutCancel(r.Context()) // once recorded, finish even if Neon hangs up
	logf := func(format string, args ...any) {
		log.Printf("neon webhook %q %s: "+format, append([]any{id, eventSendMagicLink}, args...)...)
	}
	lt := ev.EventData.LinkType
	if lt != linkTypeSignIn && lt != linkTypeEmailVerification {
		logf("link type %.40q not sent", lt)
		w.WriteHeader(http.StatusOK)
		return
	}
	to, norm, ok := normEmail(ev.email())
	if !ok || !s.neonLink(ev.EventData.LinkURL) {
		logf("no valid address or link")
		api.InvalidRequest(w)
		return
	}
	var expiresIn time.Duration
	if t, err := time.Parse(time.RFC3339Nano, ev.EventData.ExpiresAt); err == nil {
		expiresIn = t.Sub(s.now())
	}
	msg := mail.SignInLinkExpiring(to, ev.EventData.LinkURL, expiresIn) // Neon's string, unchanged
	if s.cfg.SignupMode == "invite" && lt == linkTypeSignIn {
		allowed, err := s.mayHaveAccount(ctx, norm)
		if err != nil {
			logf("invite check: %v", err)
			api.Unavailable(w)
			return
		}
		if !allowed {
			msg = mail.InviteOnly(to)
		}
	}

	// Resend keeps an Idempotency-Key for 24 hours: a send repeated for this event (a claim taken
	// over after a send that actually went out) delivers nothing more.
	msg.IdempotencyKey = id
	claimedAt, claim, err := s.claimWebhookEvent(ctx, id)
	switch {
	case err != nil:
		logf("claim event: %v", err)
		api.Unavailable(w)
		return
	case claim == claimBusy:
		logf("another delivery of this event is still sending; asking Neon to retry")
		api.Unavailable(w)
		return
	case claim == claimDone:
		logf("duplicate delivery; already handled")
		w.WriteHeader(http.StatusOK)
		return
	}
	sent, err := s.sendLimitedErr(ctx, norm, s.webhookSendTimeout, func(*ent.Tx) (mail.Message, error) { return msg, nil })
	if err != nil {
		logf("send failed (%s); Neon will retry: %v", msg.Kind, err)
		if _, derr := s.ent.ExecContext(ctx, `DELETE FROM "webhook_event" WHERE "id" = $1 AND "state" = 'pending' AND "received_at" = $2`, id, claimedAt); derr != nil {
			logf("release event after failed send: %v", derr)
		}
		api.Unavailable(w)
		return
	}
	// Handled: sent, or not sent because of the quota (a retry wouldn't change that).
	if _, err := s.ent.ExecContext(ctx, `UPDATE "webhook_event" SET "state" = 'sent' WHERE "id" = $1 AND "received_at" = $2`, id, claimedAt); err != nil {
		logf("mark event sent: %v", err) // a retry may send again once the claim is abandoned
	}
	if sent {
		logf("sent %s", msg.Kind)
	} else {
		logf("over the address's mail quota; not sent")
	}
	w.WriteHeader(http.StatusOK)
}

type claimResult int

const (
	claimOwned claimResult = iota // this delivery sends
	claimBusy                     // another delivery is sending it now
	claimDone                     // already handled
)

// claimWebhookEvent claims event id for this delivery: a new row in state pending, or the take-over
// of a pending row older than webhookAbandoned. Otherwise it reports whether the event is being
// sent (pending) or handled (sent). claimedAt identifies this claim: the later mark-sent or
// release only touches the row while it is still this claim. One statement does the
// insert-or-take-over, so concurrent deliveries can't both own the event.
func (s *Server) claimWebhookEvent(ctx context.Context, id string) (claimedAt time.Time, _ claimResult, _ error) {
	now := s.now().UTC().Truncate(time.Microsecond) // Postgres timestamptz precision, so = matches
	rows, err := s.ent.QueryContext(ctx, `INSERT INTO "webhook_event" ("id", "received_at", "state") VALUES ($1, $2, 'pending')
		ON CONFLICT ("id") DO UPDATE SET "received_at" = EXCLUDED."received_at"
		WHERE "webhook_event"."state" = 'pending' AND "webhook_event"."received_at" <= $3
		RETURNING "id"`, id, now, now.Add(-webhookAbandoned))
	if err != nil {
		return now, 0, err
	}
	owned := rows.Next()
	rows.Close()
	if err := rows.Err(); err != nil {
		return now, 0, err
	}
	if owned {
		return now, claimOwned, nil
	}
	state, err := s.ent.WebhookEvent.Query().Where(webhookevent.ID(id)).Select(webhookevent.FieldState).String(ctx)
	switch {
	case ent.IsNotFound(err):
		return now, claimBusy, nil // released just now by a failed send: let Neon retry
	case err != nil:
		return now, 0, err
	case state == string(webhookevent.StateSent):
		return now, claimDone, nil
	default:
		return now, claimBusy, nil
	}
}

// neonLink reports whether link is a sign-in link we will put in an email: it parses, has no
// user info, is on this branch's Neon Auth host (NEON_AUTH_BASE_URL), and is https (http only
// when the base URL itself is http, as in development and tests).
func (s *Server) neonLink(link string) bool {
	u, err := url.Parse(link)
	base, berr := url.Parse(s.cfg.NeonAuthBaseURL)
	if err != nil || berr != nil || u.User != nil || u.Host == "" || !strings.EqualFold(u.Host, base.Host) {
		return false
	}
	return u.Scheme == "https" || (u.Scheme == "http" && base.Scheme == "http")
}

// beforeCreateWebhook answers whether Neon may create a user. In open mode everyone may; in
// invite mode only invited addresses (case-insensitive). It is a pure read, so it is not
// deduplicated: a retried event gets the same answer. A database error is 503, which Neon treats
// as a rejection (fail closed) after its retries.
func (s *Server) beforeCreateWebhook(w http.ResponseWriter, r *http.Request, id string, ev *webhookEnvelope) {
	if s.cfg.SignupMode != "invite" {
		api.WriteJSON(w, http.StatusOK, beforeCreateAllow)
		return
	}
	_, norm, ok := normEmail(ev.email())
	if !ok {
		log.Printf("neon webhook %q %s: no valid address; rejected", id, eventUserBeforeCreate)
		api.WriteJSON(w, http.StatusOK, beforeCreateReject)
		return
	}
	invited, err := s.ent.Invite.Query().Where(invite.ID(norm)).Exist(r.Context())
	if err != nil {
		log.Printf("neon webhook %q %s: invite check: %v", id, eventUserBeforeCreate, err)
		api.Unavailable(w)
		return
	}
	if !invited {
		log.Printf("neon webhook %q %s: not invited; rejected", id, eventUserBeforeCreate)
		api.WriteJSON(w, http.StatusOK, beforeCreateReject)
		return
	}
	api.WriteJSON(w, http.StatusOK, beforeCreateAllow)
}

// mayHaveAccount reports whether the address (lower-cased) already has a Neon user or is on the
// invite list: the people a sign-in link can work for in invite mode.
func (s *Server) mayHaveAccount(ctx context.Context, norm string) (bool, error) {
	if ok, err := s.neonUserExistsByEmail(ctx, norm); err != nil || ok {
		return ok, err
	}
	return s.ent.Invite.Query().Where(invite.ID(norm)).Exist(ctx)
}
