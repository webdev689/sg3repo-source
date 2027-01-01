-- The birthday role a member was given, so that one is taken back though the settings name another by then. Empty for a
-- row from before this, whose role is the one in the settings.
ALTER TABLE birthdays ADD COLUMN role_id TEXT NOT NULL DEFAULT '';
