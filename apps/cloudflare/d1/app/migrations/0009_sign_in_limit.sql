-- What one email address may do about sign-in codes in a Malaysian day. The
-- address is kept only as a keyed hash. The jobs Worker clears earlier days.
CREATE TABLE sign_in_limit (
  address_hash TEXT NOT NULL,
  metric TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (address_hash, metric, day)
) WITHOUT ROWID;
CREATE INDEX sign_in_limit_day_idx ON sign_in_limit (day);
