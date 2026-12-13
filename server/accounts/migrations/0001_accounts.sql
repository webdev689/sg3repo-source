-- Every player is an account from their first visit: a guest, who may take a username and password later.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  username TEXT,
  -- The username in lower case, so no two accounts share one however it is typed.
  username_key TEXT UNIQUE,
  -- How the username looks (names.ts's skeleton), so no two differ only by look-alike letters.
  name_skeleton TEXT UNIQUE,
  -- `pbkdf2-sha256$<iterations>$<salt>$<key>`, the salt and the key in base64.
  password TEXT,
  created_at INTEGER NOT NULL
);
-- The guests oldest first, so the hourly sweep of unused ones reads only them.
CREATE INDEX accounts_guests_by_age ON accounts (created_at) WHERE username IS NULL;

-- A session is a random token the player's browser keeps, kept here only as its SHA-256. `seen_at` moves at most
-- once an hour; a named account's session lapses once it has gone unseen 30 days.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  seen_at INTEGER NOT NULL
);
CREATE INDEX sessions_by_account ON sessions (account_id);
CREATE INDEX sessions_by_seen ON sessions (seen_at);

-- A one-time ticket a session takes to join one room, kept only as its SHA-256, spent the first time a room shows
-- it, and gone with its session.
CREATE TABLE tickets (
  ticket_hash TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL REFERENCES sessions (token_hash) ON DELETE CASCADE,
  room TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX tickets_by_session ON tickets (session_hash);
CREATE INDEX tickets_by_expiry ON tickets (expires_at);

-- How often one address, network, name or account has asked within a fixed window, to slow guessing and floods.
-- A key names its window's start; `ends_at` is when the hourly sweep may take the row.
CREATE TABLE limits (
  key TEXT PRIMARY KEY,
  ends_at INTEGER NOT NULL,
  count INTEGER NOT NULL
);
CREATE INDEX limits_by_end ON limits (ends_at);
