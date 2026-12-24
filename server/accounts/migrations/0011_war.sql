-- The war for the galaxy (shared/war/war.ts), whole, in one row: whoever changes it names the version they read, so
-- two at once are never lost to each other.
CREATE TABLE war (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  body TEXT NOT NULL
);
