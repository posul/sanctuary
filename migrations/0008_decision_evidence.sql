-- Evidence on a decision: a photo or PDF (a screenshot of the text thread, an appraisal) (Paul, 13 Dec 2026).
ALTER TABLE photos ADD COLUMN decision_id INTEGER REFERENCES decisions(id) ON DELETE SET NULL;
