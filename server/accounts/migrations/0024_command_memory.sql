-- Mission receipts stay in the short-lived queue. A pair keeps at most eight different recollections.
-- Preserve the latest sentence from an older installation without manufacturing old achievements.
ALTER TABLE command_contacts ADD COLUMN episodes TEXT NOT NULL DEFAULT '[]';
ALTER TABLE command_contacts ADD COLUMN trust REAL NOT NULL DEFAULT 50;
ALTER TABLE command_contacts ADD COLUMN respect REAL NOT NULL DEFAULT 50;
ALTER TABLE command_contacts ADD COLUMN resentment REAL NOT NULL DEFAULT 0;
ALTER TABLE command_actions ADD COLUMN episode TEXT;
ALTER TABLE command_sorties ADD COLUMN result TEXT;
UPDATE command_contacts SET episodes = json_array(json_object('at',seen,'text',memory,'weight',35))
  WHERE history > 0 AND memory != '' AND bond != 'blocked';

-- A second witness can settle after the detailed queue has been consumed and swept.
-- Keep only the anonymous receipt and pilot as the permanent idempotency key.
CREATE TABLE command_debriefs (
  receipt TEXT NOT NULL,
  pilot TEXT NOT NULL,
  PRIMARY KEY (receipt, pilot)
) WITHOUT ROWID;
INSERT INTO command_debriefs (receipt, pilot) SELECT receipt, pilot FROM command_sorties;

DROP TRIGGER record_comrade;
CREATE TRIGGER record_comrade AFTER INSERT ON command_actions BEGIN
  -- All witnesses supply the same room observations. Only the pilot's own anonymous result
  -- can reach the public watch, once per deployment. Older rooms have no pad information.
  INSERT INTO command_debriefs (receipt, pilot)
    VALUES (NEW.receipt, NEW.pilot) ON CONFLICT (receipt, pilot) DO NOTHING;
  INSERT INTO command_sorties (receipt, pilot, at, won, result)
    SELECT NEW.receipt, NEW.pilot, NEW.at, NEW.won, json_extract(NEW.episode,'$.result')
    WHERE changes() = 1;
  INSERT INTO command_contacts (account_id, pilot)
    VALUES (NEW.account_id, NEW.pilot) ON CONFLICT (account_id, pilot) DO NOTHING;

  -- Age either the existing balance or a delayed contribution to the same clock. Project it from that
  -- clock on reads too, so a grudge that has faded cannot reappear on a new deployment.
  UPDATE command_contacts SET
    history = history + 1,
    memory = CASE WHEN NEW.at >= seen THEN NEW.memory ELSE memory END,
    seen = max(seen, NEW.at),
    trust = min(100, max(0, 50 + (trust - 50) * max(0, 1 - max(0, NEW.at - seen) / (365.0 * 86400000))
      + coalesce(json_extract(NEW.episode,'$.trust'),0) * max(0, 1 - max(0, seen - NEW.at) / (365.0 * 86400000)))),
    respect = min(100, max(0, 50 + (respect - 50) * max(0, 1 - max(0, NEW.at - seen) / (730.0 * 86400000))
      + coalesce(json_extract(NEW.episode,'$.respect'),0) * max(0, 1 - max(0, seen - NEW.at) / (730.0 * 86400000)))),
    resentment = min(100, max(0, resentment * max(0, 1 - max(0, NEW.at - seen) / (45.0 * 86400000))
      + coalesce(json_extract(NEW.episode,'$.resentment'),0) * max(0, 1 - max(0, seen - NEW.at) / (45.0 * 86400000)))),
    episodes = (
      SELECT json_group_array(json_object('at', moment, 'text', line, 'weight', weight)) FROM (
        SELECT moment, line, weight FROM (
          SELECT moment, line, weight, row_number() OVER (ORDER BY moment DESC, line) AS recent FROM (
            SELECT max(json_extract(value,'$.at')) AS moment, json_extract(value,'$.text') AS line,
              max(json_extract(value,'$.weight')) AS weight
            FROM json_each(json_insert(episodes, '$[#]', json_object(
              'at',NEW.at,'text',NEW.memory,'weight',coalesce(json_extract(NEW.episode,'$.weight'),35))))
            GROUP BY line
          )
        )
        -- Two fresh memories, then the most significant. Five days cost one point of salience.
        ORDER BY (recent <= 2) DESC, moment + weight * 5 * 86400000 DESC, moment DESC, line LIMIT 8
      )
    )
  WHERE account_id = NEW.account_id AND pilot = NEW.pilot AND bond != 'blocked';
END;
