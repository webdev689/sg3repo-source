-- A Company can now recruit from a vessel as well as a Court. Preserve open
-- notices. The two lease tables below own departure cleanup at either end.
DROP TRIGGER stop_volunteering;
DROP TRIGGER new_visit;
DROP TRIGGER change_captain;
DROP TRIGGER captain_leaves;
DROP TRIGGER member_arrives;
DROP TRIGGER member_transfers;
DROP TRIGGER invite_volunteer;
DROP TRIGGER renew_invite;
DROP TRIGGER stop_interest;
CREATE TABLE relay_posts (
 host TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 mode INTEGER NOT NULL, difficulty INTEGER NOT NULL, until INTEGER NOT NULL,
 -- NULL identifies the Court. A missed handoff cannot take a post out to orbit.
 planet TEXT
);
CREATE TABLE relay_interest (
 visitor TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 host TEXT NOT NULL REFERENCES relay_posts(host) ON DELETE CASCADE
);
INSERT INTO relay_posts(host,mode,difficulty,until) SELECT host, mode, difficulty, until FROM departures;
INSERT INTO relay_interest SELECT visitor, host FROM volunteers;
DROP TABLE volunteers;
DROP TABLE departures;
ALTER TABLE relay_posts RENAME TO departures;
ALTER TABLE relay_interest RENAME TO volunteers;
CREATE INDEX volunteers_by_host ON volunteers(host);
CREATE TRIGGER stop_volunteering AFTER INSERT ON departures
BEGIN
  DELETE FROM volunteers WHERE visitor = NEW.host;
END;
CREATE TRIGGER new_visit AFTER UPDATE OF copy, slot ON places
WHEN OLD.copy != NEW.copy OR OLD.slot IS NOT NEW.slot
BEGIN
  DELETE FROM departures WHERE host = NEW.account_id;
  DELETE FROM volunteers WHERE visitor = NEW.account_id;
END;
CREATE TRIGGER change_captain AFTER UPDATE OF leader_id ON companies
BEGIN
  DELETE FROM departures WHERE host = OLD.leader_id;
  DELETE FROM company_invites WHERE from_id = OLD.leader_id;
END;
-- A two-person Company dissolves without handing on the lead. A leader
-- explicitly leaving must retire their offers even in that case.
CREATE TRIGGER captain_leaves AFTER DELETE ON company_members
WHEN EXISTS (SELECT 1 FROM companies WHERE id = OLD.company_id AND leader_id = OLD.account_id)
BEGIN
  DELETE FROM departures WHERE host = OLD.account_id;
  DELETE FROM company_invites WHERE from_id = OLD.account_id;
END;
CREATE TRIGGER member_arrives AFTER INSERT ON company_members
BEGIN
  DELETE FROM volunteers WHERE visitor = NEW.account_id;
  DELETE FROM departures WHERE host = NEW.account_id
    AND NEW.account_id != (SELECT leader_id FROM companies WHERE id = NEW.company_id);
END;
CREATE TRIGGER member_transfers AFTER UPDATE OF company_id ON company_members
BEGIN
  DELETE FROM volunteers WHERE visitor = NEW.account_id;
  DELETE FROM departures WHERE host = NEW.account_id;
END;
CREATE TRIGGER invite_volunteer AFTER INSERT ON company_invites
BEGIN
  DELETE FROM volunteers WHERE visitor = NEW.to_id AND host = NEW.from_id;
END;
CREATE TRIGGER renew_invite AFTER UPDATE OF created_at ON company_invites
BEGIN
  DELETE FROM volunteers WHERE visitor = NEW.to_id AND host = NEW.from_id;
END;
CREATE TRIGGER stop_interest AFTER INSERT ON blocks
BEGIN
  DELETE FROM volunteers WHERE (visitor = NEW.blocker_id AND host = NEW.blocked_id)
     OR (visitor = NEW.blocked_id AND host = NEW.blocker_id);
END;

CREATE TRIGGER relay_city_arrival AFTER INSERT ON places
BEGIN
  DELETE FROM departures WHERE host=NEW.account_id;
  DELETE FROM volunteers WHERE visitor=NEW.account_id;
END;
-- Only release the posts and replies for the lease being collected. A stale
-- city row may be swept after its commander has already boarded and posted.
CREATE TRIGGER relay_city_exit AFTER DELETE ON places
BEGIN
  DELETE FROM departures WHERE host=OLD.account_id AND planet IS NULL;
  DELETE FROM volunteers WHERE visitor=OLD.account_id
    AND EXISTS (SELECT 1 FROM departures WHERE departures.host=volunteers.host AND planet IS NULL);
END;
CREATE TRIGGER relay_orbit_exit AFTER DELETE ON orbits
BEGIN
  DELETE FROM departures WHERE host=OLD.account_id AND planet IS NOT NULL;
  DELETE FROM volunteers WHERE visitor=OLD.account_id
    AND EXISTS (SELECT 1 FROM departures WHERE departures.host=volunteers.host AND planet IS NOT NULL);
END;
-- An orbit lease lasts 100 seconds. Renewals after expiry start a new visit.
CREATE TRIGGER relay_orbit_move AFTER UPDATE OF copy,planet,slot,until ON orbits
WHEN OLD.copy != NEW.copy OR OLD.planet != NEW.planet OR OLD.slot IS NOT NEW.slot OR OLD.until <= NEW.until-100000
BEGIN
  DELETE FROM departures WHERE host=OLD.account_id AND planet IS NOT NULL;
  DELETE FROM volunteers WHERE visitor=OLD.account_id
    AND EXISTS (SELECT 1 FROM departures WHERE departures.host=volunteers.host AND planet IS NOT NULL);
END;
