-- Existing city records have no verified commander. Leave them NULL until the room reports its roster again.
ALTER TABLE places ADD COLUMN slot INTEGER;
