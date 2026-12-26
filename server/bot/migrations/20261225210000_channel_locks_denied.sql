-- What @everyone was already kept from sending in a channel before /lock, for /unlock to keep from them still.
ALTER TABLE channel_locks ADD COLUMN denied TEXT NOT NULL DEFAULT '0';
