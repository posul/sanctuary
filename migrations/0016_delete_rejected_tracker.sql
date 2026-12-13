-- Paul chose to delete the old tracker and checklist drafts that were rejected because the NSW sale
-- list covers them (13 Dec 2026). Reject no longer exists: drafts are accepted or deleted.
-- Any subtasks move to the top level first; owners, links and contacts go with the tasks.
UPDATE tasks SET parent_id = NULL WHERE parent_id IN (SELECT id FROM tasks WHERE state = 'rejected' AND source IN ('tracker', 'checklist'));
UPDATE costs SET task_id = NULL WHERE task_id IN (SELECT id FROM tasks WHERE state = 'rejected' AND source IN ('tracker', 'checklist'));
UPDATE photos SET task_id = NULL WHERE task_id IN (SELECT id FROM tasks WHERE state = 'rejected' AND source IN ('tracker', 'checklist'));
DELETE FROM tasks WHERE state = 'rejected' AND source IN ('tracker', 'checklist');
