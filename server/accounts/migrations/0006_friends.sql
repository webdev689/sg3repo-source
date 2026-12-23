-- Friends: one row for each pair, from the player who asked to the player asked, waiting until the one asked accepts.
CREATE TABLE friends (
  asker_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  asked_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  accepted INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (asker_id, asked_id)
);
CREATE INDEX friends_by_asked ON friends (asked_id);
-- One row a pair whichever asked, so two asks that cross at once cannot both be kept.
CREATE UNIQUE INDEX friends_pair ON friends (min(asker_id, asked_id), max(asker_id, asked_id));

-- Whom each player blocks.
CREATE TABLE blocks (
  blocker_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX blocks_by_blocked ON blocks (blocked_id);

-- A Company of two to four; a player alone leads their own, which needs no row. A player is in one at most.
CREATE TABLE companies (
  id TEXT PRIMARY KEY,
  leader_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE INDEX companies_by_leader ON companies (leader_id);
CREATE TABLE company_members (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL
);
CREATE INDEX company_members_by_company ON company_members (company_id);
CREATE TABLE company_invites (
  from_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX company_invites_by_to ON company_invites (to_id);

-- When each player's game last asked after their friends, which it does as long as it is played.
CREATE TABLE seen (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  seen_at INTEGER NOT NULL
);

-- Which copy of the city each player is in, and from which network, until a while after that copy last said so.
CREATE TABLE places (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  copy INTEGER NOT NULL,
  network TEXT NOT NULL,
  until INTEGER NOT NULL
);
CREATE INDEX places_by_copy ON places (copy);
CREATE INDEX places_by_network ON places (network);
