-- The level of whoever is aboard, which shows beside their name over the vessel.
ALTER TABLE orbits ADD COLUMN level INTEGER NOT NULL DEFAULT 1;
