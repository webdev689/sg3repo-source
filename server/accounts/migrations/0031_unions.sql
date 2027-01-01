-- The campaign and the register move under one compare-and-swap on a watch.
-- Private save keys never appear on the radio, even in a guest list.
CREATE TABLE union_clock (
 id INTEGER PRIMARY KEY CHECK(id=1),
 revision INTEGER NOT NULL DEFAULT 0,
 stamp TEXT NOT NULL DEFAULT '',
 roll TEXT,
 first_watch INTEGER,
 enabled INTEGER NOT NULL DEFAULT 1
);
INSERT INTO union_clock(id) VALUES (1);
CREATE TRIGGER first_watch_complete AFTER INSERT ON command_population
BEGIN
 UPDATE union_clock SET first_watch=NULL WHERE id=1;
END;
CREATE TABLE union_pages (page INTEGER PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE union_handles (
 account_id TEXT NOT NULL,
 game TEXT NOT NULL,
 actor TEXT NOT NULL UNIQUE,
 tag TEXT NOT NULL DEFAULT '' CHECK(tag='' OR tag GLOB '[A-Z][A-Z][A-Z][A-Z]'),
 PRIMARY KEY(account_id,game),
 FOREIGN KEY(account_id,game) REFERENCES saves(account_id,game) ON DELETE CASCADE
);
CREATE TABLE union_positions (
 actor TEXT PRIMARY KEY REFERENCES union_handles(actor) ON DELETE CASCADE,
 tag TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, yaw REAL NOT NULL, until INTEGER NOT NULL
);
CREATE TABLE union_commands (
 actor TEXT NOT NULL REFERENCES union_handles(actor) ON DELETE CASCADE,
 nonce TEXT NOT NULL,
 action TEXT NOT NULL,
 at INTEGER NOT NULL,
 PRIMARY KEY(actor,nonce)
);
CREATE TABLE union_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, receipt TEXT UNIQUE, body TEXT NOT NULL);
CREATE TRIGGER retire_union_handle AFTER DELETE ON union_handles
BEGIN
 INSERT INTO union_events(body) VALUES(json_object('retired', OLD.actor));
END;
CREATE TABLE union_receipts(receipt TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TRIGGER union_paid AFTER INSERT ON union_events WHEN NEW.receipt IS NOT NULL
BEGIN
 INSERT INTO union_receipts VALUES (NEW.receipt);
END;

-- A short-lived chat line retains its verified author's tag as sent. Changing
-- commander slots or leaving a Union must not relabel earlier messages.
ALTER TABLE chat_lines ADD COLUMN union_tag TEXT CHECK(union_tag IS NULL OR union_tag GLOB '[A-Z][A-Z][A-Z][A-Z]');
