-- A retry must answer with the same revision even after later corrections.
-- Older receipts have no exact revision. Their garage has seen at least that
-- change, and the phone's next pull still starts at its own cursor.
ALTER TABLE applied ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;
UPDATE applied SET rev = (SELECT rev FROM garage WHERE id = applied.garage_id);
