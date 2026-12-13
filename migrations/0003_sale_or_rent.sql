-- Sale or rent: the prep is the same, so the app no longer assumes a lease.
-- The target date becomes a "ready by" date (listing or lease start), and the project records
-- which way it is going (undecided until the three of them decide).

ALTER TABLE project RENAME COLUMN target_lease_date TO target_date;
ALTER TABLE project ADD COLUMN outcome TEXT NOT NULL DEFAULT 'undecided' CHECK (outcome IN ('undecided', 'sale', 'rent'));

UPDATE tasks SET category = 'Sale or lease' WHERE category = 'Leasing';
UPDATE doc_links SET kind = 'Contract' WHERE kind = 'Lease';

-- Reword the imported drafts that assumed renting, only where nobody has changed them yet.
UPDATE tasks SET notes = 'Who pays for skip, repairs, travel? Reimburse from rent or sale proceeds later? Suggested owner: All three. From the old tracker sheet.'
  WHERE source = 'tracker' AND title = 'Agree a shared budget and how costs are split' AND version = 1;
UPDATE tasks SET notes = replace(notes, 'signs the PM agreement and lease for Mum.', 'signs the agency agreement and the lease or sale contract for Mum.')
  WHERE source = 'tracker' AND title = 'Confirm who holds Power of Attorney or Enduring Guardianship' AND version = 1;
UPDATE tasks SET title = 'Tell the insurer the house is vacant; plan cover for the sale or lease',
  notes = replace(notes, 'Vacant cover now, landlord policy from the lease start.', 'Vacant cover now; landlord policy from a lease start, or cover until settlement if selling.')
  WHERE source = 'tracker' AND title = 'Tell the insurer the house is vacant; plan the switch to a landlord policy' AND version = 1;
UPDATE tasks SET title = 'Get advice on how a sale or rent affects Mum''s aged care fees, pension and tax'
  WHERE source = 'tracker' AND title = 'Get advice on how rent affects Mum''s aged care fees, pension and tax' AND version = 1;
UPDATE tasks SET title = 'Sale and rental appraisals from two or three Tamworth agents'
  WHERE source = 'tracker' AND title = 'Appraisals from two or three Tamworth property managers' AND version = 1;
UPDATE tasks SET title = 'Check NSW minimum rental standards (if renting)'
  WHERE source = 'tracker' AND title = 'Check NSW minimum rental standards' AND version = 1;
UPDATE tasks SET title = 'Choose an agent and sign the agency agreement'
  WHERE source = 'tracker' AND title = 'Choose a property manager and sign the agreement' AND version = 1;
UPDATE tasks SET title = 'Agree the price or rent, and the dates',
  notes = coalesce(notes, '') || ' If selling: list price, and auction or private treaty.'
  WHERE source = 'tracker' AND title = 'Agree the rent, start date and pet rules' AND version = 1;
UPDATE tasks SET title = 'Open a separate bank account for the rent or sale proceeds'
  WHERE source = 'tracker' AND title = 'Open a separate bank account for the rent' AND version = 1;
UPDATE tasks SET title = 'Agent lists and markets the house'
  WHERE source = 'tracker' AND title = 'Property manager lists and markets the house' AND version = 1;
UPDATE tasks SET title = 'Final check and hand keys to the agent',
  notes = 'Entry condition report with the property manager if renting; pre-settlement inspection if selling. ' || coalesce(notes, '')
  WHERE source = 'tracker' AND title = 'Final check and hand keys to the property manager' AND version = 1;
-- Smoke alarms are required in every NSW home, sold or rented, so that one stays as it is.
UPDATE tasks SET title = 'Water efficiency measures, so the tenant can be charged for water (if renting)'
  WHERE source = 'checklist' AND version = 1 AND title = 'Water efficiency measures (needed to charge the tenant for water)';
UPDATE tasks SET title = title || ' (if renting)'
  WHERE source = 'checklist' AND version = 1 AND title NOT LIKE '%(if renting)' AND title NOT LIKE 'Smoke alarms%';

-- The decision itself, as a draft to review, after the appraisals and the aged care advice.
INSERT INTO tasks (title, notes, state, category, priority, due_date, source)
VALUES ('Decide: sell or rent', 'Weigh the sale and rental appraisals, the aged care and tax advice, and what Mum wants. Record it on Decisions and set it in Settings.', 'draft', 'Sale or lease', 'must', '2027-02-11', 'claude');
INSERT INTO task_links (task_id, depends_on_id)
  SELECT d.id, t.id FROM tasks d, tasks t
  WHERE d.title = 'Decide: sell or rent' AND t.source = 'tracker'
    AND (t.title LIKE '%appraisals%' OR t.title LIKE 'Get advice on how%');
INSERT INTO task_links (task_id, depends_on_id)
  SELECT t.id, d.id FROM tasks d, tasks t
  WHERE d.title = 'Decide: sell or rent' AND t.source = 'tracker'
    AND t.title IN ('Choose an agent and sign the agency agreement', 'Agree the price or rent, and the dates');
