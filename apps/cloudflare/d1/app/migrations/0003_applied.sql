-- Which changes were already made. A phone that lost the answer sends the same one
-- again, and by then somebody else may have corrected the row. Cleared after a while
-- by the jobs Worker.
CREATE TABLE applied (
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  op TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (garage_id, op)
) WITHOUT ROWID;
CREATE INDEX applied_at_idx ON applied (at);
