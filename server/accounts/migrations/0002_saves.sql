-- Each account's save of a game the rooms play, as the room last wrote it: The Hollow Orbit's profile, its JSON as the
-- mission writes it. Only the rooms read and write it, through their service binding; it goes with its account.
CREATE TABLE saves (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  body TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, game)
);
