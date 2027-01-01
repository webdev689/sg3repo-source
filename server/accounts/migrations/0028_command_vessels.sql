-- Private armories are independently addressable. The 500 public service records share
-- one compact checkpoint. A failed compare-and-swap must commit neither half of a watch.
ALTER TABLE command_population ADD COLUMN stamp TEXT NOT NULL DEFAULT '';
CREATE TABLE command_vessels (
  pilot TEXT PRIMARY KEY,
  body TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX command_pending ON command_sorties(pilot, seq);

-- A damaged vessel can miss a checkpoint. Keep only those receipts pending
-- beyond the shared cursor until the original vessel has been repaired.
ALTER TABLE command_sorties ADD COLUMN deferred INTEGER NOT NULL DEFAULT 0;
CREATE INDEX command_deferred ON command_sorties(seq) WHERE deferred = 1;
