-- A transient flag for the commander's level badge. The orbit row expires with their presence.
ALTER TABLE orbits ADD COLUMN busy INTEGER NOT NULL DEFAULT 0 CHECK (busy IN (0, 1));
-- A row from before slots can still hold a place but cannot admit its owner to chat until refreshed.
ALTER TABLE orbits ADD COLUMN slot INTEGER NOT NULL DEFAULT -1;
