-- The hourly sweep finds old audit rows by when they were written; nothing finds a panel's session by its user.
CREATE INDEX audit_log_at ON audit_log (at);
DROP INDEX panel_sessions_user;
