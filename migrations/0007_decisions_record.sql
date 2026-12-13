-- Decisions are a record of what has already been agreed (by phone or text), not a way to agree
-- (Paul, 13 Dec 2026). No per-person agreement ticks; every decision has a date.
UPDATE decisions SET decided_on = substr(created_at, 1, 10) WHERE decided_on IS NULL;
DROP TABLE decision_agreements;
