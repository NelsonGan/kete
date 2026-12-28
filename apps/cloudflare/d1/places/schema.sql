-- Petrol stations, EV chargers, car washes, workshops and tyre shops.
--
-- Not user data: the jobs Worker rebuilds it every week from OpenStreetMap, so
-- this file is idempotent and re-applied on every deploy.

CREATE TABLE IF NOT EXISTS place (
  -- The source's own id with its type in front, such as `n123` or `w456`.
  id TEXT NOT NULL PRIMARY KEY,
  -- fuel, charge, wash, workshop or tyres (POI_KINDS in packages/shared).
  kind TEXT NOT NULL,
  -- Lower-case brand key, such as `petronas`. Null for an independent.
  brand TEXT,
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  -- `cellOf(lat, lon)`: the square the app asks for.
  cell TEXT NOT NULL,
  street TEXT,
  city TEXT,
  -- `Poi['tags']` as JSON.
  tags TEXT NOT NULL DEFAULT '{}',
  -- The refresh that last saw it. A place missing from a full refresh is closed.
  seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS place_kind_cell_idx ON place (kind, cell);
