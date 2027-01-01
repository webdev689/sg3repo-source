-- Only a return after a shared mission can start a new private conversation.
-- Guard the write itself across simultaneous polls, rotating rosters and restarts.
ALTER TABLE command_contacts ADD COLUMN greeted_at INTEGER NOT NULL DEFAULT 0;
CREATE TRIGGER check_reunion BEFORE INSERT ON command_radio
WHEN json_extract(NEW.context, '$.reunion') = 1
BEGIN
  SELECT RAISE(IGNORE) WHERE NEW.audience IS NOT NULL OR NEW.source IS NOT NULL
    OR json_extract(NEW.room,'$[0]') != 'attachment'
    OR NOT EXISTS (
      SELECT 1 FROM command_contacts
      WHERE account_id = json_extract(NEW.room,'$[1]') AND pilot = NEW.pilot
        AND muted = 0 AND bond != 'blocked' AND history > 0
        AND greeted_at < seen AND seen <= NEW.sent_at - 259200000)
    OR EXISTS (SELECT 1 FROM command_preferences
      WHERE account_id = json_extract(NEW.room,'$[1]') AND (radio=0 OR invites=0))
    OR EXISTS (SELECT 1 FROM command_contacts
      WHERE account_id = json_extract(NEW.room,'$[1]') AND greeted_at > NEW.sent_at - 86400000);
END;
CREATE TRIGGER record_reunion AFTER INSERT ON command_radio
WHEN json_extract(NEW.context, '$.reunion') = 1
BEGIN
  UPDATE command_contacts SET greeted_at = NEW.sent_at
    WHERE account_id = json_extract(NEW.room,'$[1]') AND pilot = NEW.pilot;
END;
