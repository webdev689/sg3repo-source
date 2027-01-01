-- The short context dies with its line. A private agreement stores only a difficulty
-- and a named precaution. Neither queue below contains quotations from player chat.
ALTER TABLE command_radio ADD COLUMN context TEXT;
ALTER TABLE command_radio ADD COLUMN peer TEXT;
ALTER TABLE command_radio ADD COLUMN exchange_id TEXT;
ALTER TABLE command_radio ADD COLUMN phase INTEGER;
CREATE UNIQUE INDEX command_exchange_turn ON command_radio(exchange_id, phase) WHERE exchange_id IS NOT NULL;

ALTER TABLE command_population ADD COLUMN last_talk INTEGER NOT NULL DEFAULT 0;
CREATE TABLE command_conversations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  pilot TEXT NOT NULL,
  peer TEXT NOT NULL,
  topic TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE TRIGGER record_exchange AFTER INSERT ON command_radio WHEN NEW.phase = 2 BEGIN
  INSERT INTO command_conversations(pilot,peer,topic,at)
    VALUES(NEW.pilot,NEW.peer,json_extract(NEW.context,'$.topic'),NEW.sent_at);
END;

ALTER TABLE command_contacts ADD COLUMN agreement TEXT;
ALTER TABLE command_contacts ADD COLUMN agreed_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE command_contacts ADD COLUMN flown_at INTEGER;
ALTER TABLE command_contacts ADD COLUMN flown_level INTEGER;

CREATE TRIGGER remember_agreement AFTER INSERT ON command_radio
WHEN NEW.source IS NOT NULL AND NEW.audience IS NULL AND json_extract(NEW.room,'$[0]') = 'attachment'
  AND json_extract(NEW.context,'$.topic') = 'plan' AND json_extract(NEW.context,'$.plan.state') = 'agreed'
BEGIN
  INSERT INTO command_contacts(account_id,pilot,agreement,agreed_at)
    SELECT author_id,NEW.pilot,json_extract(NEW.context,'$.plan'),NEW.sent_at
    FROM chat_lines WHERE id = NEW.source AND author_id = json_extract(NEW.room,'$[1]')
    ON CONFLICT(account_id,pilot) DO UPDATE SET agreement=excluded.agreement, agreed_at=excluded.agreed_at,
      flown_at=NULL,flown_level=NULL WHERE bond!='blocked' AND muted=0;
END;

CREATE TRIGGER withdraw_agreement AFTER INSERT ON command_radio
WHEN NEW.source IS NOT NULL AND NEW.audience IS NULL AND json_extract(NEW.room,'$[0]') = 'attachment'
  AND json_extract(NEW.context,'$.topic') = 'cancel' AND json_extract(NEW.context,'$.plan.state') = 'declined'
BEGIN
  UPDATE command_contacts SET agreement=NULL,agreed_at=0,flown_at=NULL,flown_level=NULL
    WHERE account_id=(SELECT author_id FROM chat_lines WHERE id=NEW.source)
    AND pilot=NEW.pilot AND flown_at IS NULL;
END;

-- Use event time even if payments are delivered out of order. A confirmed
-- deployment proves its difficulty, never anybody's intentions or tactics.
CREATE TRIGGER check_agreement AFTER INSERT ON command_actions BEGIN
  UPDATE command_contacts SET flown_at=NEW.at,flown_level=json_extract(NEW.episode,'$.level')
    WHERE account_id=NEW.account_id AND pilot=NEW.pilot AND bond!='blocked' AND agreement IS NOT NULL
      -- An agreement made in the field applies to the next launch. Old rooms supplied only the end time.
      AND coalesce(json_extract(NEW.episode,'$.began'), NEW.at) > agreed_at
      AND coalesce(json_extract(NEW.episode,'$.began'), NEW.at) <= agreed_at+604800000
      AND (flown_at IS NULL OR NEW.at<flown_at);
END;
