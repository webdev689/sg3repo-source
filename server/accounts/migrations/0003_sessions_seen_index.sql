-- Nothing finds sessions by when they were last seen: a named account's lapsed session is kept until its browser
-- comes back, and a guest's go with it.
DROP INDEX sessions_by_seen;
