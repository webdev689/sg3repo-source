-- Both ends require a current Court seat. A departure expires with the visit,
-- on changing copies or commanders, or when the leader closes the notice.
CREATE TABLE departures (
  host TEXT PRIMARY KEY REFERENCES places(account_id) ON DELETE CASCADE,
  mode INTEGER NOT NULL,
  difficulty INTEGER NOT NULL,
  until INTEGER NOT NULL
);
CREATE TABLE volunteers (
  visitor TEXT PRIMARY KEY REFERENCES places(account_id) ON DELETE CASCADE,
  host TEXT NOT NULL REFERENCES departures(host) ON DELETE CASCADE
);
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
