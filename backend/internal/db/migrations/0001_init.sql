-- v1 schema. Times are Unix milliseconds. IDs are random text with a type prefix.
-- users holds no credentials: each sign-in method gets its own table keyed by user_id, so
-- passkeys (passkeys) and Google (oauth_accounts) can be added later without touching users.

CREATE TABLE users (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL,              -- as entered (trimmed), for display
  email_norm        TEXT NOT NULL UNIQUE,       -- lower-cased, for lookups
  email_verified_at INTEGER,
  name              TEXT,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL
);

CREATE TABLE password_credentials (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hash       TEXT NOT NULL,                     -- PHC argon2id string
  updated_at INTEGER NOT NULL
);

-- Single-use secrets sent by email: 6-digit verify codes and reset tokens. Only hashes are stored:
-- HMAC(key, purpose|id|code) for codes, SHA-256(token) for reset tokens.
CREATE TABLE email_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash BLOB NOT NULL UNIQUE,
  attempts   INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX email_tokens_user ON email_tokens(user_id, purpose, created_at);

CREATE TABLE sessions (
  id                  TEXT PRIMARY KEY,         -- public handle, never the token
  token_hash          BLOB NOT NULL UNIQUE,     -- SHA-256 of the cookie token
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at          INTEGER NOT NULL,
  last_seen_at        INTEGER NOT NULL,
  expires_at          INTEGER NOT NULL,         -- sliding, 30 days
  absolute_expires_at INTEGER NOT NULL,         -- created_at + 90 days
  last_auth_at        INTEGER,                  -- last password proof (sign-in, reauth, reset, change)
  user_agent          TEXT,
  ip_hash             TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

-- Failed-password counters, keyed by HMAC of the normalised email (whether or not the account
-- exists) or of the client IP.
CREATE TABLE login_throttle (
  key            BLOB PRIMARY KEY,
  failures       INTEGER NOT NULL,
  last_failed_at INTEGER NOT NULL,
  locked_until   INTEGER
);

-- Emails sent per address (HMAC of the normalised email), for the 5-per-hour cap.
CREATE TABLE email_sends (
  key     BLOB NOT NULL,
  sent_at INTEGER NOT NULL
);
CREATE INDEX email_sends_key ON email_sends(key, sent_at);

-- Invite list for SIGNUP_MODE=invite.
CREATE TABLE invites (
  email_norm TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- What a user may access. Decoupled from payments.
CREATE TABLE entitlements (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier       TEXT NOT NULL,                     -- member | premium
  source     TEXT NOT NULL,                     -- signup | stripe | manual | promo
  source_ref TEXT,
  starts_at  INTEGER NOT NULL,
  ends_at    INTEGER,                           -- NULL = no expiry
  created_at INTEGER NOT NULL
);
CREATE INDEX entitlements_user ON entitlements(user_id);

CREATE TABLE content (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  summary       TEXT NOT NULL DEFAULT '',
  kind          TEXT NOT NULL CHECK (kind IN ('article', 'video', 'download')),
  required_tier TEXT NOT NULL,
  body_md       TEXT,
  body_html     TEXT,                           -- sanitised at seed time
  media_key     TEXT,                           -- later: Stream UID or R2 key
  published_at  INTEGER,                        -- NULL = draft
  sort_order    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE progress (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_id TEXT NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  completed  INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, content_id)
);

-- Security events, kept 12 months. Rows are anonymised (user_id, user_agent NULL) when the
-- account is deleted.
CREATE TABLE audit_log (
  id         TEXT PRIMARY KEY,
  user_id    TEXT,
  event      TEXT NOT NULL,
  ip_hash    TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX audit_user ON audit_log(user_id, created_at);
CREATE INDEX audit_time ON audit_log(created_at);
