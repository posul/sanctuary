-- Subtasks: a task can be part of another task, up to three levels (task, subtask, sub-subtask).
-- The depth limit and loops are checked by the Worker (shared/tree.ts). Deleting a task moves its
-- subtasks up a level (routes/tasks.ts); SET NULL is only the fallback.
ALTER TABLE tasks ADD COLUMN parent_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
CREATE INDEX tasks_parent ON tasks(parent_id);
