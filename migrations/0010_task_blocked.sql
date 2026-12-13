-- Adds the 'blocked' task status (Paul, 13 Dec 2026). SQLite can't change a CHECK, so the table is
-- rebuilt. Dropping the old table fires the ON DELETE actions of the tables that point at it
-- (owners, links and contacts are deleted; photos and costs lose their task), so those are saved
-- first and put back after.
CREATE TABLE keep_owners AS SELECT * FROM task_owners;
CREATE TABLE keep_links AS SELECT * FROM task_links;
CREATE TABLE keep_contacts AS SELECT * FROM task_contacts;
CREATE TABLE keep_photos AS SELECT id, task_id FROM photos WHERE task_id IS NOT NULL;
CREATE TABLE keep_costs AS SELECT id, task_id FROM costs WHERE task_id IS NOT NULL;

CREATE TABLE tasks_new (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'active', 'rejected')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'waiting', 'blocked', 'done')),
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
  done_at TEXT,
  parent_id INTEGER REFERENCES tasks_new(id) ON DELETE SET NULL,
  milestone INTEGER NOT NULL DEFAULT 0 CHECK (milestone IN (0, 1))
);
INSERT INTO tasks_new (id, title, notes, state, status, category, priority, area_id, trip_id, start_date, due_date, duration_days, source, version, created_by, created_at, last_edited_by, last_edited_at, accepted_by, accepted_at, done_by, done_at, parent_id, milestone)
  SELECT id, title, notes, state, status, category, priority, area_id, trip_id, start_date, due_date, duration_days, source, version, created_by, created_at, last_edited_by, last_edited_at, accepted_by, accepted_at, done_by, done_at, NULL, milestone FROM tasks;
UPDATE tasks_new SET parent_id = (SELECT t.parent_id FROM tasks t WHERE t.id = tasks_new.id);
DROP TABLE tasks;
ALTER TABLE tasks_new RENAME TO tasks;
CREATE INDEX tasks_state ON tasks(state);
CREATE INDEX tasks_parent ON tasks(parent_id);

INSERT INTO task_owners SELECT * FROM keep_owners;
INSERT INTO task_links SELECT * FROM keep_links;
INSERT INTO task_contacts SELECT * FROM keep_contacts;
UPDATE photos SET task_id = (SELECT k.task_id FROM keep_photos k WHERE k.id = photos.id) WHERE id IN (SELECT id FROM keep_photos);
UPDATE costs SET task_id = (SELECT k.task_id FROM keep_costs k WHERE k.id = costs.id) WHERE id IN (SELECT id FROM keep_costs);
DROP TABLE keep_owners;
DROP TABLE keep_links;
DROP TABLE keep_contacts;
DROP TABLE keep_photos;
DROP TABLE keep_costs;
