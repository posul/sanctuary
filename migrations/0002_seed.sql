-- Starting data: the property, its rooms and places, the agent shortlist, and draft tasks.
-- Every task here is a DRAFT: it only counts once someone accepts it in the app.

INSERT INTO project (id, name, address) VALUES (1, 'Sanctuary', '3 Sanctuary Place, The Peak, Hillvue NSW 2340');

INSERT INTO areas (name, kind, sort_order) VALUES ('Bedroom 1 (main)', 'room', 1);
INSERT INTO areas (name, kind, sort_order) VALUES ('Bedroom 2', 'room', 2);
INSERT INTO areas (name, kind, sort_order) VALUES ('Bedroom 3', 'room', 3);
INSERT INTO areas (name, kind, sort_order) VALUES ('Bedroom 4', 'room', 4);
INSERT INTO areas (name, kind, sort_order) VALUES ('Living', 'room', 5);
INSERT INTO areas (name, kind, sort_order) VALUES ('Dining', 'room', 6);
INSERT INTO areas (name, kind, sort_order) VALUES ('Kitchen', 'room', 7);
INSERT INTO areas (name, kind, sort_order) VALUES ('Bathroom', 'room', 8);
INSERT INTO areas (name, kind, sort_order) VALUES ('Ensuite', 'room', 9);
INSERT INTO areas (name, kind, sort_order) VALUES ('Laundry', 'room', 10);
INSERT INTO areas (name, kind, sort_order) VALUES ('Garage', 'place', 11);
INSERT INTO areas (name, kind, sort_order) VALUES ('Front garden', 'place', 12);
INSERT INTO areas (name, kind, sort_order) VALUES ('Back garden', 'place', 13);
INSERT INTO areas (name, kind, sort_order) VALUES ('Utilities (meter box, hot water, solar, air conditioning)', 'place', 14);

INSERT INTO contacts (name, organisation, role, notes) VALUES ('Stuart Southwell', 'Southwell Property', 'Agent', 'On the agent shortlist. Paul handles agents for now.');
INSERT INTO contacts (name, organisation, role, notes) VALUES ('Elders Real Estate Tamworth', 'Elders Real Estate', 'Agent', 'On the agent shortlist. Paul handles agents for now.');

INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Agree a shared budget and how costs are split', 'Who pays for skip, repairs, travel? Reimburse from rent later? Suggested owner: All three. From the old tracker sheet.', 'draft', 'Admin and legal', '2026-12-24', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Plan the Tamworth trip dates', 'Easter 2027 (26 to 29 March) suits the big sorting trip. Suggested owner: All three. From the old tracker sheet.', 'draft', 'Coordination', '2026-12-24', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Confirm who holds Power of Attorney or Enduring Guardianship', 'Whoever holds it signs the PM agreement and lease for Mum. From the old tracker sheet.', 'draft', 'Admin and legal', '2026-12-31', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Tell the insurer the house is vacant; plan the switch to a landlord policy', 'Vacant cover now, landlord policy from the lease start. From the old tracker sheet.', 'draft', 'Admin and legal', '2027-01-07', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Get advice on how rent affects Mum''s aged care fees, pension and tax', 'Accountant, or a Services Australia Financial Information Service officer. From the old tracker sheet.', 'draft', 'Admin and legal', '2027-01-14', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Redirect Mum''s mail; update or close utilities, internet and subscriptions', 'Keep power and water on for trips and tradies. From the old tracker sheet.', 'draft', 'Admin and legal', '2027-01-14', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Walk through every room and photograph everything', 'Add the photos to each room in Sanctuary so keepsakes can be agreed from Sydney. From the old tracker sheet.', 'draft', 'Clear-out', '2027-01-28', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Find and secure important papers, photos, jewellery and valuables', 'Bring them back to Sydney or store securely. From the old tracker sheet.', 'draft', 'Clear-out', '2027-01-28', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Find a local contact for access and check-ins', 'Neighbour, friend or tradie. Leave a spare key. From the old tracker sheet.', 'draft', 'Coordination', '2027-01-28', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Building and pest inspection', 'Book before the trip; the report sets the repair list. From the old tracker sheet.', 'draft', 'Repairs', '2027-01-28', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Appraisals from two or three Tamworth property managers', 'Shortlist: Stuart Southwell (Southwell Property) and Elders Real Estate. Ask each what repairs they''d advise and the expected rent. Suggested owner: Paul. From the old tracker sheet.', 'draft', 'Leasing', '2027-01-28', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Ask Mum which things she wants to keep', 'From the old tracker sheet.', 'draft', 'Clear-out', '2027-02-04', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Agree keepsakes between the three of us', 'Use the photos; fair way to pick (take turns). Suggested owner: All three. From the old tracker sheet.', 'draft', 'Clear-out', '2027-02-25', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Check NSW minimum rental standards', 'Smoke alarms, locks, ventilation, water efficiency. PM can help. From the old tracker sheet.', 'draft', 'Repairs', '2027-02-25', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Book a valuer or estate sale for valuable items', 'Only if there is anything of real value. From the old tracker sheet.', 'draft', 'Clear-out', '2027-03-11', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Book skip or rubbish removal and donation pick-ups', 'Vinnies, Salvos, Lifeline Tamworth. Check what they accept. From the old tracker sheet.', 'draft', 'Clear-out', '2027-03-18', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Sort each room: keep, donate or dump', 'Broad brush, a room or place at a time. Several days needed for a 4-bedroom house. Suggested owner: All three. From the old tracker sheet.', 'draft', 'Clear-out', '2027-03-25', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Move keepsakes to Sydney or to Mum', 'Hire a van or removalist. From the old tracker sheet.', 'draft', 'Clear-out', '2027-03-25', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Choose a property manager and sign the agreement', 'Choose between Southwell Property and Elders Real Estate. Suggested owner: Paul. From the old tracker sheet.', 'draft', 'Leasing', '2027-04-08', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Get quotes and book repairs', 'From the inspection report and PM advice. From the old tracker sheet.', 'draft', 'Repairs', '2027-04-08', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Painting, carpets and garden tidy-up', 'Local contact can let tradies in if not done on a trip. From the old tracker sheet.', 'draft', 'Repairs', '2027-05-06', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Agree the rent, start date and pet rules', 'Paul''s starting point: 12-month lease, unfurnished, pets allowed, rent hunch about $1,000 a week. Suggested owner: All three. From the old tracker sheet.', 'draft', 'Leasing', '2027-05-06', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Open a separate bank account for the rent', 'From the old tracker sheet.', 'draft', 'Admin and legal', '2027-05-20', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Property manager lists and markets the house', 'Paul is the contact with the agent for now. Suggested owner: Paul. From the old tracker sheet.', 'draft', 'Leasing', '2027-05-27', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Book the final deep clean', 'Many PMs require a bond clean standard. From the old tracker sheet.', 'draft', 'Cleaning and garden', '2027-06-10', 'tracker');
INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES ('Final check and hand keys to the property manager', 'Do an entry condition report walk-through with the PM. Suggested owner: Paul. From the old tracker sheet.', 'draft', 'Leasing', '2027-06-17', 'tracker');

-- NSW minimum standards checklist, as draft repair tasks to confirm with the agent.
INSERT INTO tasks (title, notes, state, category, priority, source) VALUES ('Smoke alarms working and compliant', 'NSW minimum rental standards. Confirm with the agent.', 'draft', 'Repairs', 'must', 'checklist');
INSERT INTO tasks (title, notes, state, category, priority, source) VALUES ('Locks on external doors and accessible windows', 'NSW minimum rental standards. Confirm with the agent.', 'draft', 'Repairs', 'must', 'checklist');
INSERT INTO tasks (title, notes, state, category, priority, source) VALUES ('Water efficiency measures (needed to charge the tenant for water)', 'NSW minimum rental standards. Confirm with the agent.', 'draft', 'Repairs', 'must', 'checklist');
INSERT INTO tasks (title, notes, state, category, priority, source) VALUES ('Electricity, plumbing, hot water and drainage working', 'NSW minimum rental standards. Confirm with the agent.', 'draft', 'Repairs', 'must', 'checklist');
INSERT INTO tasks (title, notes, state, category, priority, source) VALUES ('Adequate ventilation and lighting in every room; bathroom privacy', 'NSW minimum rental standards. Confirm with the agent.', 'draft', 'Repairs', 'must', 'checklist');
