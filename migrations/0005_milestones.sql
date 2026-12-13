-- Milestones: a moment rather than work (for example "Listed" or "Keys handed over"). Shown as a
-- diamond on the Gantt at the task's due date; it can still wait for tasks and be waited for.
ALTER TABLE tasks ADD COLUMN milestone INTEGER NOT NULL DEFAULT 0 CHECK (milestone IN (0, 1));
