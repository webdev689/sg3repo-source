-- What missions have paid each commander, all told, and the last of those missions, as JSON
-- (server/accounts/earnings.ts). The rooms that run the missions add to it, and the commander's file and crew take from
-- it what they have yet to have. It hangs off its commander's save, so it goes when the commander does.
CREATE TABLE earnings (
  account_id TEXT NOT NULL,
  game TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (account_id, game),
  FOREIGN KEY (account_id, game) REFERENCES saves (account_id, game) ON DELETE CASCADE
);
