-- Membership is permanent for the life of the account, even if all four commanders are replaced.
CREATE TABLE founders (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE
);
INSERT INTO founders(account_id) SELECT id FROM accounts;

-- To end issuance, drop only this trigger in a later migration. Keep the grants.
CREATE TRIGGER grant_founder AFTER INSERT ON accounts BEGIN
  INSERT INTO founders(account_id) VALUES (NEW.id);
END;
