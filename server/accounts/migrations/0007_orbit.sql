-- Whose vessel each player is aboard and round which planet, with the copy of that orbit and the place in it the vessel
-- has, until a while after their game last said so. How it and its player look to the others is kept as their file has
-- it, so no one's file is read again for each player who sees them.
CREATE TABLE orbits (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  -- The account whose vessel it is: their own, or their Company's leader's.
  ship TEXT NOT NULL,
  planet TEXT NOT NULL,
  copy INTEGER NOT NULL,
  place INTEGER NOT NULL,
  callsign TEXT NOT NULL,
  vessel TEXT NOT NULL,
  livery INTEGER NOT NULL,
  pledge TEXT,
  until INTEGER NOT NULL
);
CREATE INDEX orbits_by_planet ON orbits (planet, copy);
