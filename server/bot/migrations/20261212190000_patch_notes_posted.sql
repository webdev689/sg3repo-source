-- Where each server's daily patch notes stand: the newest merge it was told of, and when it last had its day's post.
CREATE TABLE patch_notes_posted (
  guild_id TEXT PRIMARY KEY,
  through TEXT NOT NULL,
  at INTEGER NOT NULL
);
