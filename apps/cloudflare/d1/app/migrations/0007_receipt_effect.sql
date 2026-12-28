-- Undo can succeed without changing a live row. Retrying must give the same
-- answer. Older receipts leave the phone to learn the result from its pull.
ALTER TABLE applied ADD COLUMN changed INTEGER NOT NULL DEFAULT 0;
