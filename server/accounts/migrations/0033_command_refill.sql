-- Ending a manual visit delays automatic boarding only. Social requests keep their own timer.
ALTER TABLE command_contacts ADD COLUMN refill_after INTEGER NOT NULL DEFAULT 0;
