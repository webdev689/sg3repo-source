-- This account owns every note. No user concepts enter the public population.
-- A revision is the server-created transmission that last changed this notebook.
CREATE TABLE command_notebooks (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  pilot TEXT NOT NULL,
  revision TEXT NOT NULL,
  updated INTEGER NOT NULL,
  body TEXT NOT NULL CHECK (length(body) <= 16000 AND json_valid(body)),
  PRIMARY KEY (account_id,pilot)
);
CREATE INDEX notebook_age ON command_notebooks(updated);
