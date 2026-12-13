-- Changes that migrations made (imports, rewording, rejecting overlapping drafts) left a time but no
-- editor, so Home showed "Someone". Stamp them as Claude (id 0); with no connector record the app
-- shows "Claude (import)". Future data migrations must set last_edited_by = 0 themselves.
UPDATE tasks SET last_edited_by = 0 WHERE last_edited_by IS NULL AND last_edited_at IS NOT NULL AND source <> 'person';
UPDATE contacts SET last_edited_by = 0 WHERE last_edited_by IS NULL AND last_edited_at IS NOT NULL;
UPDATE areas SET last_edited_by = 0 WHERE last_edited_by IS NULL AND last_edited_at IS NOT NULL;
UPDATE decisions SET last_edited_by = 0 WHERE last_edited_by IS NULL AND last_edited_at IS NOT NULL;
