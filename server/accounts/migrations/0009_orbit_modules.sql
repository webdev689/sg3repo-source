-- The levels of a vessel's modules, two bits each, so the others round its planet see its hull as it is.
ALTER TABLE orbits ADD COLUMN modules INTEGER NOT NULL DEFAULT 0;
