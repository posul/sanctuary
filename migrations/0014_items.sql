-- Special items in a room or place that need attention (Paul, 13 Dec 2026): not an inventory. Each
-- says what happens to it; "Everything else" style group items are fine. Photos can show an item.
CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'undecided' CHECK (outcome IN ('undecided', 'keep', 'sell', 'donate', 'dump', 'family')),
  taker_id INTEGER REFERENCES people(id),
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);
CREATE INDEX items_area ON items(area_id);
ALTER TABLE photos ADD COLUMN item_id INTEGER REFERENCES items(id) ON DELETE SET NULL;
