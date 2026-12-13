-- Contacts become companies with their people (Paul, 13 Dec 2026). A person can belong to a company
-- (company_id); people with no company stand alone. Costs can say who was paid (contact_id: a
-- company or a person). `organisation` stays as a copy of the company name, for search.
ALTER TABLE contacts ADD COLUMN kind TEXT NOT NULL DEFAULT 'person' CHECK (kind IN ('company', 'person'));
ALTER TABLE contacts ADD COLUMN company_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL;
ALTER TABLE costs ADD COLUMN contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL;

-- Contacts named after their own organisation are companies.
UPDATE contacts SET kind = 'company' WHERE organisation IS NOT NULL AND name = organisation;
-- People whose organisation has no company contact yet get one.
INSERT INTO contacts (name, organisation, kind, role, created_by, last_edited_by, last_edited_at)
  SELECT organisation, organisation, 'company', min(role), 0, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM contacts p
  WHERE kind = 'person' AND organisation IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.kind = 'company' AND c.name = p.organisation)
  GROUP BY organisation;
UPDATE contacts SET company_id = (SELECT c.id FROM contacts c WHERE c.kind = 'company' AND c.name = contacts.organisation)
  WHERE kind = 'person' AND organisation IS NOT NULL;
CREATE INDEX contacts_company ON contacts(company_id);
