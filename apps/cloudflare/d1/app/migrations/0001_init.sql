-- Kete's own data: accounts, garages, and everything a driver logs.
--
-- Versioned migrations rather than one idempotent schema file, because this
-- database holds what people typed: a new column has to be an ALTER TABLE that
-- runs once. Add a file, never edit an applied one.

-- Better Auth's tables (1.7), in its own column naming.

CREATE TABLE "user" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE "session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);
CREATE INDEX "session_userId_idx" ON "session" ("userId");

CREATE TABLE "account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "account_userId_idx" ON "account" ("userId");
CREATE INDEX "account_providerId_accountId_idx" ON "account" ("providerId", "accountId");

CREATE TABLE "verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");

CREATE TABLE "rateLimit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "count" INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL
);

-- Apple asks for a user's tokens to be revoked with their account. Sealed.
CREATE TABLE apple_token (
  user_id TEXT NOT NULL PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  refresh_token TEXT NOT NULL
);

CREATE TABLE user_settings (
  user_id TEXT NOT NULL PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'en',
  prefs TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

-- RevenueCat's answer about a user, kept so a request never waits on it.
CREATE TABLE subscription (
  user_id TEXT NOT NULL PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  is_pro INTEGER NOT NULL DEFAULT 0,
  product_id TEXT,
  store TEXT,
  period_type TEXT,
  will_renew INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  checked_at INTEGER NOT NULL DEFAULT 0
);

-- What a tier meters, per calendar month in Malaysia.
CREATE TABLE usage_counter (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  metric TEXT NOT NULL,
  period TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, metric, period)
);

-- A garage is what people share: vehicles, their history, and the drivers
-- whose MyKads fill them. Everybody owns exactly one and can join others.
-- `rev` counts its changes; a phone asks for what came after the last one it saw.
CREATE TABLE garage (
  id TEXT NOT NULL PRIMARY KEY,
  owner_id TEXT NOT NULL UNIQUE REFERENCES "user" ("id") ON DELETE CASCADE,
  name TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE garage_member (
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (garage_id, user_id)
);
CREATE INDEX garage_member_user_idx ON garage_member (user_id);

-- One open link per garage. Only its hash can be looked up; the code itself is
-- sealed so the owner can be shown the same link again.
CREATE TABLE garage_invite (
  garage_id TEXT NOT NULL PRIMARY KEY REFERENCES garage (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  code_sealed TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- The synced tables. Columns are packages/shared/src/schema.ts, field for
-- field, plus rev and updated_at (a test compares them). Booleans are 0 or 1
-- and JSON is text.

CREATE TABLE person (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  user_id TEXT REFERENCES "user" ("id") ON DELETE SET NULL,
  name TEXT NOT NULL,
  budi INTEGER NOT NULL DEFAULT 1,
  quota_ml INTEGER,
  balance_ml INTEGER,
  balance_at INTEGER,
  sort INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX person_garage_rev_idx ON person (garage_id, rev);

CREATE TABLE vehicle (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  power TEXT NOT NULL,
  plate TEXT NOT NULL,
  ev_plate INTEGER NOT NULL DEFAULT 0,
  name TEXT,
  make TEXT,
  model TEXT,
  year INTEGER,
  catalogue_id TEXT,
  body TEXT NOT NULL,
  cc INTEGER,
  motor_kw REAL,
  tank_ml INTEGER,
  battery_wh INTEGER,
  grade TEXT,
  paint TEXT NOT NULL,
  face TEXT NOT NULL,
  photo_id TEXT,
  region TEXT NOT NULL,
  saloon INTEGER,
  start_km INTEGER NOT NULL,
  start_at INTEGER NOT NULL,
  daily_km REAL,
  charges_at TEXT,
  road_tax_until TEXT,
  insurance_until TEXT,
  insurer TEXT,
  ncd_percent REAL,
  person_id TEXT REFERENCES person (id) ON DELETE SET NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  archived_at INTEGER,
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX vehicle_garage_rev_idx ON vehicle (garage_id, rev);

CREATE TABLE entry (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL REFERENCES vehicle (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  odo_km INTEGER,
  odo_source TEXT,
  amount_sen INTEGER NOT NULL,
  place_id TEXT,
  place_name TEXT,
  place_brand TEXT,
  lat REAL,
  lon REAL,
  person_id TEXT REFERENCES person (id) ON DELETE SET NULL,
  note TEXT,
  media TEXT NOT NULL DEFAULT '[]',
  detail TEXT NOT NULL DEFAULT '{}',
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX entry_garage_rev_idx ON entry (garage_id, rev);
CREATE INDEX entry_vehicle_at_idx ON entry (vehicle_id, at);

CREATE TABLE reminder (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL REFERENCES vehicle (id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  title TEXT,
  every_km INTEGER,
  every_months INTEGER,
  last_km INTEGER,
  last_on TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  snoozed_until TEXT,
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX reminder_garage_rev_idx ON reminder (garage_id, rev);
CREATE INDEX reminder_vehicle_idx ON reminder (vehicle_id);

CREATE TABLE document (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  vehicle_id TEXT REFERENCES vehicle (id) ON DELETE CASCADE,
  person_id TEXT REFERENCES person (id) ON DELETE SET NULL,
  entry_id TEXT REFERENCES entry (id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  title TEXT,
  until TEXT,
  media TEXT NOT NULL DEFAULT '[]',
  note TEXT,
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX document_garage_rev_idx ON document (garage_id, rev);
CREATE INDEX document_vehicle_idx ON document (vehicle_id);

CREATE TABLE trip (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL REFERENCES vehicle (id) ON DELETE CASCADE,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  both_ways INTEGER NOT NULL DEFAULT 0,
  on_date TEXT NOT NULL,
  km INTEGER NOT NULL,
  energy_sen INTEGER NOT NULL,
  toll_sen INTEGER NOT NULL,
  people TEXT NOT NULL DEFAULT '[]',
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX trip_garage_rev_idx ON trip (garage_id, rev);
CREATE INDEX trip_vehicle_idx ON trip (vehicle_id);

-- What was deleted, so other phones drop it too. The row itself is gone.
CREATE TABLE tombstone (
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  PRIMARY KEY (garage_id, table_name, row_id)
);
CREATE INDEX tombstone_garage_rev_idx ON tombstone (garage_id, rev);

-- Files in R2 under g/<garage>/<id>: receipts, papers, cut-outs.
CREATE TABLE media (
  id TEXT NOT NULL PRIMARY KEY,
  garage_id TEXT NOT NULL REFERENCES garage (id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_by TEXT REFERENCES "user" ("id") ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX media_garage_idx ON media (garage_id);

-- Weekly pump prices in sen a litre, from data.gov.my. Written by the jobs Worker.
CREATE TABLE fuel_price (
  date TEXT NOT NULL PRIMARY KEY,
  ron95 INTEGER NOT NULL,
  ron95_budi INTEGER NOT NULL,
  ron97 INTEGER NOT NULL,
  diesel INTEGER NOT NULL,
  diesel_budi INTEGER NOT NULL,
  diesel_east INTEGER NOT NULL
);
