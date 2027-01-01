-- The contact is scoped to its own account. Twelve witnessed deployments survive receipt cleanup.
-- Never migrate a recruit's identity from a line of text or an old report without the pad mapping.
ALTER TABLE command_contacts ADD COLUMN veterans TEXT NOT NULL DEFAULT '[]';

CREATE TRIGGER remember_starfarer AFTER INSERT ON command_actions
WHEN json_type(NEW.episode,'$.encounter') = 'object'
BEGIN
  -- A new deployment can also create the contact. The order of the debrief triggers is unspecified.
  INSERT INTO command_contacts(account_id, pilot) VALUES(NEW.account_id, NEW.pilot)
    ON CONFLICT(account_id, pilot) DO NOTHING;
  UPDATE command_contacts SET veterans = (
    SELECT json_group_array(json(item)) FROM (
      SELECT value AS item FROM json_each(
        json_insert(veterans,'$[#]',json_extract(NEW.episode,'$.encounter'))
      )
      ORDER BY json_extract(value,'$.at') DESC, key DESC LIMIT 12
    )
  ) WHERE account_id = NEW.account_id AND pilot = NEW.pilot AND bond != 'blocked';
END;
