-- Outlives the garage. The jobs Worker clears it after one last sweep for
-- uploads that were in progress when access was revoked.
CREATE TABLE erase_garage (
  garage_id TEXT NOT NULL PRIMARY KEY,
  queued_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX media_created_idx ON media (created_at);
