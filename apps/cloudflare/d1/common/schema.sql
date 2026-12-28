-- What is the same for every driver: places, pump prices and the forecast.
--
-- Kept apart from anything about a person. The jobs Worker can rebuild all of it
-- from its public sources, so this file is idempotent and re-applied on every
-- deploy.

-- Petrol stations, EV chargers, car washes, workshops and tyre shops, from
-- OpenStreetMap every week.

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

-- Weekly pump prices in sen a litre, from the Ministry of Finance. `date` is the
-- first day they apply.
CREATE TABLE IF NOT EXISTS fuel_price (
  date TEXT NOT NULL PRIMARY KEY,
  ron95 INTEGER NOT NULL,
  ron95_budi INTEGER NOT NULL,
  ron97 INTEGER NOT NULL,
  diesel INTEGER NOT NULL,
  diesel_budi INTEGER NOT NULL,
  diesel_east INTEGER NOT NULL
);

-- MET Malaysia's seven-day forecast for each district, four times a day.
CREATE TABLE IF NOT EXISTS forecast (
  -- `weatherAreas` in packages/data.
  area TEXT NOT NULL,
  date TEXT NOT NULL,
  -- none, some or storm.
  rain TEXT NOT NULL,
  -- The parts of the day it rains in, as a JSON list.
  parts TEXT NOT NULL,
  min INTEGER NOT NULL,
  max INTEGER NOT NULL,
  PRIMARY KEY (area, date)
) WITHOUT ROWID;
