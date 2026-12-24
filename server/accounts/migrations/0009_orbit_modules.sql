-- The modules a vessel has upgraded, one bit each, so the others round its planet see its hull as it is.
ALTER TABLE orbits ADD COLUMN modules INTEGER NOT NULL DEFAULT 0;
