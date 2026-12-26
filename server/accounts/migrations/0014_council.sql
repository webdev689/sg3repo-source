-- Only the account's latest choice. The four councils sit together, so neither another commander nor
-- another faction grants a second vote. The war holds only totals. A mission seals its ballots in the
-- very transaction that adds their votes. Deleting a commander cannot undo a sealed vote.
CREATE TABLE council_ballots (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  opened INTEGER NOT NULL,
  faction TEXT NOT NULL,
  region TEXT NOT NULL,
  chosen_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  seal TEXT
);
CREATE INDEX ballots_by_end ON council_ballots (ends_at);
