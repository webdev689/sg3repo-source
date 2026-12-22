-- The Discord account linked to each account, by its id alone, so its player signs in with it and the Discord bot
-- finds their faction. No two accounts share one.
ALTER TABLE accounts ADD COLUMN discord_id TEXT;
CREATE UNIQUE INDEX accounts_by_discord ON accounts (discord_id);

-- An account linked to Discord has a way back to it, so it is no unused guest for the hourly sweep to read.
DROP INDEX accounts_guests_by_age;
CREATE INDEX accounts_guests_by_age ON accounts (created_at) WHERE username IS NULL AND discord_id IS NULL;

-- 1 for a session opened by signing in with Discord, which shows whose the account is without its password.
ALTER TABLE sessions ADD COLUMN by_discord INTEGER NOT NULL DEFAULT 0;

-- A Discord sign-in under way. It is kept first by the state sent to Discord, then, once Discord has said who came
-- (`discord_id`), by the one-time code the page takes back; both, and the page's nonce, only as their SHA-256.
CREATE TABLE discord_asks (
  key_hash TEXT PRIMARY KEY,
  nonce_hash TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  -- The page to go back to.
  back TEXT NOT NULL,
  -- 1 to link the account that asks and never sign in to another.
  link INTEGER NOT NULL,
  discord_id TEXT,
  expires_at INTEGER NOT NULL
);
CREATE INDEX discord_asks_by_account ON discord_asks (account_id);
CREATE INDEX discord_asks_by_expiry ON discord_asks (expires_at);
