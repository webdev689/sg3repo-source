-- The mission an AI commander plans for a player who answered their listing (commandLead.ts): null for one who only
-- follows, and empty until they have chosen.
ALTER TABLE command_duty ADD COLUMN plan TEXT;
