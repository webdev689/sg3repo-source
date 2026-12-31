-- Simulation identities have no credentials, spendable player currency, ballot or human membership.
CREATE TABLE command_population (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  hour INTEGER NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL
);

CREATE TABLE command_preferences (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  fill INTEGER NOT NULL DEFAULT 0,
  invites INTEGER NOT NULL DEFAULT 1,
  radio INTEGER NOT NULL DEFAULT 1,
  regiment TEXT NOT NULL DEFAULT '',
  asked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE command_contacts (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  pilot TEXT NOT NULL,
  bond TEXT NOT NULL DEFAULT 'none',
  muted INTEGER NOT NULL DEFAULT 0,
  auxiliary INTEGER NOT NULL DEFAULT 0,
  history INTEGER NOT NULL DEFAULT 0,
  memory TEXT NOT NULL DEFAULT '',
  line TEXT NOT NULL DEFAULT '',
  invited INTEGER NOT NULL DEFAULT 0,
  cooldown INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, pilot)
);

-- One timed reservation per commander, never a human Company seat. A late heartbeat cannot evict its new holder.
CREATE TABLE command_duty (
  pilot TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  automatic INTEGER NOT NULL,
  since INTEGER NOT NULL,
  until INTEGER NOT NULL
);
CREATE INDEX duty_owner ON command_duty (owner, until);
CREATE INDEX duty_expiry ON command_duty (until);

-- Each accepted sortie records its own crew memories in the same transaction as the mission payment.
CREATE TABLE command_actions (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  receipt TEXT NOT NULL,
  pilot TEXT NOT NULL,
  at INTEGER NOT NULL,
  won INTEGER NOT NULL,
  memory TEXT NOT NULL,
  PRIMARY KEY (account_id, game, receipt, pilot)
);
CREATE INDEX command_action_time ON command_actions (at);
-- Several people can be paid for one deployment. Count it once for each pilot, even if
-- the first accepted payment arrives after the clock has advanced past the sortie.
CREATE TABLE command_sorties (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt TEXT NOT NULL,
  pilot TEXT NOT NULL,
  at INTEGER NOT NULL,
  won INTEGER NOT NULL,
  UNIQUE (receipt, pilot)
);
CREATE INDEX command_sortie_time ON command_sorties (at);
CREATE TRIGGER record_comrade AFTER INSERT ON command_actions BEGIN
  INSERT INTO command_sorties (receipt, pilot, at, won)
    VALUES (NEW.receipt, NEW.pilot, NEW.at, NEW.won) ON CONFLICT (receipt, pilot) DO NOTHING;
  INSERT INTO command_contacts (account_id, pilot, history, memory, seen)
    VALUES (NEW.account_id, NEW.pilot, 1, NEW.memory, NEW.at)
    ON CONFLICT (account_id, pilot) DO UPDATE SET history = history + 1,
      memory = CASE WHEN NEW.at >= seen THEN NEW.memory ELSE memory END,
      seen = max(seen, NEW.at) WHERE bond != 'blocked';
END;

-- An opt-out travels with the line. Re-enabling AI later cannot authorize an earlier conversation.
ALTER TABLE chat_lines ADD COLUMN allow_radio INTEGER NOT NULL DEFAULT 0;

-- Typed radio traffic is stored away from human authors. Replies are visible only with their source line.
CREATE TABLE command_radio (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL,
  audience TEXT,
  pilot TEXT NOT NULL,
  callsign TEXT NOT NULL,
  words TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  source TEXT UNIQUE REFERENCES chat_lines (id) ON DELETE CASCADE,
  cadence INTEGER NOT NULL,
  UNIQUE (room, cadence)
);
CREATE INDEX radio_age ON command_radio (sent_at);
CREATE INDEX radio_room ON command_radio (room, sent_at);
CREATE TABLE command_reports (
  reporter TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  pilot TEXT NOT NULL,
  words TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (reporter, line_id)
);
CREATE INDEX command_report_time ON command_reports (at);

CREATE TABLE command_hosts (
  company_id TEXT PRIMARY KEY REFERENCES companies (id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE
);

-- A passenger cannot keep commanding the vessel they left. Human Companies never wait for an AI lease.
CREATE TRIGGER release_on_join AFTER INSERT ON company_members BEGIN
  DELETE FROM command_duty WHERE owner = NEW.account_id
    AND owner != (SELECT leader_id FROM companies WHERE id = NEW.company_id);
END;
CREATE TRIGGER release_on_move AFTER UPDATE OF company_id ON company_members BEGIN
  DELETE FROM command_duty WHERE owner = NEW.account_id
    AND owner != (SELECT leader_id FROM companies WHERE id = NEW.company_id);
END;
CREATE TRIGGER release_on_transfer AFTER UPDATE OF leader_id ON companies
WHEN OLD.leader_id != NEW.leader_id BEGIN
  DELETE FROM command_duty WHERE owner = OLD.leader_id;
  DELETE FROM command_hosts WHERE company_id = OLD.id;
END;

-- The duty roster can change during combat. A deployed crew stays exclusive to that flight.
CREATE TABLE command_flights (
  receipt TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  pilots TEXT NOT NULL,
  company TEXT,
  inactive TEXT NOT NULL DEFAULT '[]',
  revision INTEGER NOT NULL DEFAULT 0,
  until INTEGER NOT NULL
);
CREATE INDEX command_flight_company ON command_flights (company, owner, until);
CREATE INDEX command_flight_expiry ON command_flights (until);

-- A Company keeps its human channel throughout a deployment. A question still waiting
-- on the old roster must not wake a replacement, even on a quick exit and rejoin.
-- Only the latest line can ever prompt a reply. Delivered messages stay untouched.
CREATE TRIGGER launch_radio AFTER INSERT ON command_flights WHEN NEW.company IS NOT NULL BEGIN
  UPDATE chat_lines SET allow_radio = 0 WHERE allow_radio = 1 AND id = (
    SELECT id FROM chat_lines WHERE room = json_array('company', NEW.company)
    ORDER BY sent_at DESC, rowid DESC LIMIT 1
  ) AND NOT EXISTS (SELECT 1 FROM command_radio WHERE source = chat_lines.id);
END;
CREATE TRIGGER handoff_radio AFTER UPDATE OF inactive ON command_flights
WHEN NEW.company IS NOT NULL AND NEW.inactive != OLD.inactive BEGIN
  UPDATE chat_lines SET allow_radio = 0 WHERE allow_radio = 1 AND id = (
    SELECT id FROM chat_lines WHERE room = json_array('company', NEW.company)
    ORDER BY sent_at DESC, rowid DESC LIMIT 1
  ) AND NOT EXISTS (SELECT 1 FROM command_radio WHERE source = chat_lines.id);
END;
CREATE TRIGGER landing_radio AFTER DELETE ON command_flights WHEN OLD.company IS NOT NULL BEGIN
  UPDATE chat_lines SET allow_radio = 0 WHERE allow_radio = 1 AND id = (
    SELECT id FROM chat_lines WHERE room = json_array('company', OLD.company)
    ORDER BY sent_at DESC, rowid DESC LIMIT 1
  ) AND NOT EXISTS (SELECT 1 FROM command_radio WHERE source = chat_lines.id);
END;
