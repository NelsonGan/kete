-- A delayed copy of a refused operation must get the same answer, even if
-- a vehicle slot has opened or a missing parent has since arrived.
ALTER TABLE applied ADD COLUMN refused TEXT;
