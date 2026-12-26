-- The war row carries only a short history. Room retries need their first answer even on a busy front.
-- A receipt holds no voter details. Review times use the war's UTC hours.
CREATE TABLE war_receipts (
  id TEXT PRIMARY KEY NOT NULL,
  review INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX receipts_by_review ON war_receipts (review);

-- Preserve every existing result still known at rollout, including legacy id-and-movement receipts.
INSERT INTO war_receipts (id, review, body)
SELECT json_extract(r.value, '$.id'), json_extract(w.body, '$.hour') + 72, r.value
FROM war AS w, json_each(w.body, '$.counted') AS r;
