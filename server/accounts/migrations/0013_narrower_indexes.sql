-- Only accounts linked to Discord are looked up by it. Those with none, nearly all of them, stay out of this index, so
-- the hourly sweep finds unused guests by accounts_guests_by_age rather than reading every account not linked.
DROP INDEX accounts_by_discord;
CREATE UNIQUE INDEX accounts_by_discord ON accounts (discord_id) WHERE discord_id IS NOT NULL;

-- A player is shown the newest hundred who wait on them, and this finds those without reading all who ever asked.
DROP INDEX friends_by_asked;
CREATE INDEX friends_by_asked ON friends (asked_id, accepted, created_at);
