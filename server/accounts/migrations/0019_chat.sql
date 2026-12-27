-- A seat is unique to one admission, including a departure and rejoin in the same millisecond.
-- Existing Companies need seats before the first message. Foreign keys clear departed members.
CREATE TABLE chat_seats (
  seat INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL UNIQUE REFERENCES company_members (account_id) ON DELETE CASCADE
);
INSERT INTO chat_seats (account_id) SELECT account_id FROM company_members;
CREATE TRIGGER chat_join AFTER INSERT ON company_members BEGIN
  INSERT INTO chat_seats (account_id) VALUES (NEW.account_id);
END;
CREATE TRIGGER chat_move AFTER UPDATE OF company_id, joined_at ON company_members BEGIN
  DELETE FROM chat_seats WHERE account_id = NEW.account_id;
  INSERT INTO chat_seats (account_id) VALUES (NEW.account_id);
END;

-- Short-lived public and Company feeds. The audience key is computed from existing game membership.
CREATE TABLE chat_lines (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  room TEXT NOT NULL,
  audience TEXT, -- The seats in the Company at send time, NULL for a public room.
  sent_at INTEGER NOT NULL,
  words TEXT NOT NULL,
  folded TEXT NOT NULL
);
CREATE INDEX chat_by_room ON chat_lines (room, sent_at);
CREATE INDEX chat_by_author ON chat_lines (author_id, sent_at);
CREATE INDEX chat_by_age ON chat_lines (sent_at);

-- Private review queue. A report copies the actual line, never evidence supplied by a client.
-- This row survives the short feed window. Both account deletions and the hourly sweep clear it.
CREATE TABLE chat_reports (
  reporter_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  words TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  reported_at INTEGER NOT NULL,
  PRIMARY KEY (reporter_id, line_id)
);
CREATE INDEX chat_reports_by_author ON chat_reports (author_id);
CREATE INDEX chat_reports_by_age ON chat_reports (reported_at);

-- Only an operator can impose a timed restriction. A pile of reports cannot silence another player.
CREATE TABLE chat_restrictions (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  until INTEGER NOT NULL
);
CREATE INDEX chat_restrictions_by_end ON chat_restrictions (until);
