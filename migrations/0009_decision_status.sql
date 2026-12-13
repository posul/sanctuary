-- Decisions get a status (Paul, 13 Dec 2026): draft, proposed, agreed or rejected. Agreement still
-- happens by phone or text; the status records where it stands. decided_on is the date it was agreed
-- or rejected. Everything recorded so far was agreed.
ALTER TABLE decisions ADD COLUMN status TEXT NOT NULL DEFAULT 'agreed' CHECK (status IN ('draft', 'proposed', 'agreed', 'rejected'));
