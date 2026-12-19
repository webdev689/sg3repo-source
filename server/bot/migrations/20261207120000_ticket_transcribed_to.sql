-- The newest message in the last transcript posted of an open ticket ('0' for one that held none, '' for none
-- posted): a ticket kept open because Discord would not delete its channel posts only what is written after it.
ALTER TABLE tickets ADD COLUMN transcribed_to TEXT NOT NULL DEFAULT '';
