-- Sanctuary schema. Every editable table carries version + created/last-edited stamps so edits can
-- detect conflicts and feed "changes since your last visit". Person id 0 is Claude (hidden).

CREATE TABLE project (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  target_lease_date TEXT,            -- ISO date; empty until there is a target
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  last_edited_by INTEGER,
  last_edited_at TEXT
);

CREATE TABLE people (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE,              -- null for Claude
  email TEXT,                        -- for the Cloudflare Access allow-list
  password_hash TEXT,                -- pbkdf2$iterations$salt$hash
  is_admin INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  session_epoch INTEGER NOT NULL DEFAULT 1,
  colour TEXT NOT NULL DEFAULT 'c1',
  last_visit_at TEXT,
  previous_visit_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO people (id, name, username, active, colour) VALUES (0, 'Claude', NULL, 0, 'c0');

CREATE TABLE areas (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'room' CHECK (kind IN ('room', 'place')),
  decision TEXT,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'sorted', 'cleared', 'cleaned')),
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

CREATE TABLE trips (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  purpose TEXT,
  report TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

CREATE TABLE trip_people (
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id),
  PRIMARY KEY (trip_id, person_id)
);

CREATE TABLE contacts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  organisation TEXT,
  role TEXT,                          -- Agent, Trade, Charity, Council, Utility, Neighbour, Other
  phone TEXT,
  email TEXT,
  website TEXT,
  notes TEXT,
  owner_id INTEGER REFERENCES people(id),
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'active', 'rejected')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'waiting', 'done')),
  category TEXT NOT NULL DEFAULT 'Other',
  priority TEXT CHECK (priority IN ('must', 'nice')),
  area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
  trip_id INTEGER REFERENCES trips(id) ON DELETE SET NULL,
  start_date TEXT,
  due_date TEXT,
  duration_days INTEGER NOT NULL DEFAULT 1 CHECK (duration_days >= 1),
  source TEXT NOT NULL DEFAULT 'person' CHECK (source IN ('person', 'tracker', 'claude', 'checklist')),
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT,
  accepted_by INTEGER REFERENCES people(id),
  accepted_at TEXT,
  done_by INTEGER REFERENCES people(id),
  done_at TEXT
);
CREATE INDEX tasks_state ON tasks(state);

CREATE TABLE task_owners (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id),
  PRIMARY KEY (task_id, person_id)
);

CREATE TABLE task_links (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  depends_on_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_id),
  CHECK (task_id <> depends_on_id)
);

CREATE TABLE task_contacts (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, contact_id)
);

CREATE TABLE costs (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  date TEXT NOT NULL,
  paid_by INTEGER REFERENCES people(id),
  repaid_by TEXT NOT NULL DEFAULT 'not_set' CHECK (repaid_by IN ('not_set', 'mum_estate', 'future_rent', 'shared')),
  reimbursed_on TEXT,
  tax_category TEXT NOT NULL DEFAULT 'Other',
  task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  trip_id INTEGER REFERENCES trips(id) ON DELETE SET NULL,
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

-- Photos and PDFs. One table, one UI component: a photo belongs to an area, a task, a cost, or several.
CREATE TABLE photos (
  id INTEGER PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  note TEXT,
  area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
  task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  cost_id INTEGER REFERENCES costs(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

CREATE TABLE decisions (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  detail TEXT,
  decided_on TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

CREATE TABLE decision_agreements (
  decision_id INTEGER NOT NULL REFERENCES decisions(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id),
  agreed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (decision_id, person_id)
);

-- Links to papers kept elsewhere (shared iCloud folders etc.). Nothing sensitive is stored here.
CREATE TABLE doc_links (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Other',
  url TEXT NOT NULL,
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES people(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_edited_by INTEGER REFERENCES people(id),
  last_edited_at TEXT
);

-- Append-only log of every change Claude makes through the connector (before/after JSON), for review and undo.
CREATE TABLE mcp_writes (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  tool TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id INTEGER,
  before_json TEXT,
  after_json TEXT,
  connected_by INTEGER REFERENCES people(id),
  client_name TEXT
);
