-- The population row remains the sole owner of the clock, payment cursors and write fence.
-- Its new manifest names a generation of pages. A vessel issue can advance the fence alone.
CREATE TABLE command_pages (
  page INTEGER PRIMARY KEY CHECK (page >= 0),
  generation TEXT NOT NULL,
  first_pilot INTEGER NOT NULL CHECK (first_pilot >= 0),
  body TEXT NOT NULL CHECK (length(CAST(body AS BLOB)) <= 720000 AND json_valid(body))
);

CREATE TRIGGER command_clear_pages AFTER DELETE ON command_population BEGIN
  DELETE FROM command_pages;
END;
