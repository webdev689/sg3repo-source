-- What is told once Discord answers again.
-- giveaways.draws      how many times winners were drawn. A row not ended with a draw has winners still to tell.
-- social_seen_again    the feeds with an item Discord did not answer for: their `checked_at` is 0 until read again.
ALTER TABLE giveaways ADD COLUMN draws INTEGER NOT NULL DEFAULT 0;
CREATE INDEX social_seen_again ON social_seen (guild_id) WHERE checked_at = 0;
