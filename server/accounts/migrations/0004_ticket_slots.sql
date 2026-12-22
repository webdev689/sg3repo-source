-- The commander slot a ticket joins with, so the room loads and keeps that commander's file and no other of the
-- account's. A ticket taken by a page from before the slots joins the first.
ALTER TABLE tickets ADD COLUMN slot INTEGER NOT NULL DEFAULT 0;
