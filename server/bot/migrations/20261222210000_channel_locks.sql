-- What @everyone was let send in a channel before /lock, for /unlock to give back.
CREATE TABLE channel_locks (
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  allowed TEXT NOT NULL,
  PRIMARY KEY (guild_id, channel_id)
) WITHOUT ROWID;
