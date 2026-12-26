-- A request's arrival orders edits across devices. The effective choice time still determines which
-- flights qualify. Older rows keep their original chosen_at for both until the next endorsement.
ALTER TABLE council_ballots ADD COLUMN requested_at INTEGER;

-- A previous worker can commit between the receipts migration and deployment. Keep those results too.
INSERT OR IGNORE INTO war_receipts (id, review, body)
SELECT json_extract(r.value, '$.id'), json_extract(w.body, '$.hour') + 72, r.value
FROM war AS w, json_each(w.body, '$.counted') AS r;

-- Make the receipt an invariant of the war write itself, including a rolling deployment. A new mission
-- always prepends its receipt. A duplicate from a worker too old to read the table aborts the entire write.
CREATE TRIGGER war_initial_receipts AFTER INSERT ON war
BEGIN
  INSERT INTO war_receipts (id, review, body)
  SELECT json_extract(r.value, '$.id'), json_extract(NEW.body, '$.hour') + 72, r.value
  FROM json_each(NEW.body, '$.counted') AS r;
END;

CREATE TRIGGER war_new_receipt AFTER UPDATE OF body ON war
WHEN json_extract(NEW.body, '$.counted[0].id') IS NOT NULL
 AND json_extract(NEW.body, '$.counted[0].id') IS NOT json_extract(OLD.body, '$.counted[0].id')
BEGIN
  INSERT INTO war_receipts (id, review, body)
  VALUES (json_extract(NEW.body, '$.counted[0].id'), json_extract(NEW.body, '$.hour') + 72,
          json_extract(NEW.body, '$.counted[0]'));
END;
