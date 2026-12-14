-- Tasks keep the order people drag them into on the Tasks page. Siblings sort by sort_order;
-- it starts as the order the page showed (due date, then id), spaced by 10.
ALTER TABLE tasks ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
UPDATE tasks SET sort_order = 10 * (
  SELECT rn FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY COALESCE(due_date, start_date, '9999'), id) AS rn FROM tasks) r WHERE r.id = tasks.id
);
