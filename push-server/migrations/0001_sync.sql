-- Data sync: the app's rows, per Google account (its "sub"; no email is kept).
-- Apply with: npx wrangler d1 migrations apply myprogress-sync --remote

-- One counter per account: every change gets the next number, so a phone asks for "everything after N".
CREATE TABLE accounts (
  account TEXT PRIMARY KEY,
  seq INTEGER NOT NULL DEFAULT 0
);

-- One row of the app (a transaction, a note, a setting…). data is the row as JSON; NULL once it was deleted.
CREATE TABLE items (
  account TEXT NOT NULL,
  tbl TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT,
  updated INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account, tbl, id)
);

-- "After N", in order, with the sizes to cut a page without reading the data.
CREATE INDEX items_seq ON items (account, seq, size);
