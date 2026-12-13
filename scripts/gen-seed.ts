// Writes migrations/0002_seed.sql from seed/tracker-tasks.json. Run once; the output is committed.
import { readFileSync, writeFileSync } from 'node:fs'

const q = (s: string | null) => (s === null || s === '' ? 'NULL' : `'${s.replace(/'/g, "''")}'`)
const tasks = JSON.parse(readFileSync('seed/tracker-tasks.json', 'utf8')) as [string, string, string, string, string][]

const lines: string[] = [
  '-- Starting data: the property, its rooms and places, the agent shortlist, and draft tasks.',
  '-- Every task here is a DRAFT: it only counts once someone accepts it in the app.',
  '',
  "INSERT INTO project (id, name, address) VALUES (1, 'Sanctuary', '3 Sanctuary Place, The Peak, Hillvue NSW 2340');",
  '',
]

const areas: [string, 'room' | 'place'][] = [
  ['Bedroom 1 (main)', 'room'], ['Bedroom 2', 'room'], ['Bedroom 3', 'room'], ['Bedroom 4', 'room'],
  ['Living', 'room'], ['Dining', 'room'], ['Kitchen', 'room'], ['Bathroom', 'room'], ['Ensuite', 'room'], ['Laundry', 'room'],
  ['Garage', 'place'], ['Front garden', 'place'], ['Back garden', 'place'], ['Utilities (meter box, hot water, solar, air conditioning)', 'place'],
]
areas.forEach(([name, kind], i) => lines.push(`INSERT INTO areas (name, kind, sort_order) VALUES (${q(name)}, '${kind}', ${i + 1});`))
lines.push('')
lines.push("INSERT INTO contacts (name, organisation, role, notes) VALUES ('Stuart Southwell', 'Southwell Property', 'Agent', 'On the agent shortlist. Paul handles agents for now.');")
lines.push("INSERT INTO contacts (name, organisation, role, notes) VALUES ('Elders Real Estate Tamworth', 'Elders Real Estate', 'Agent', 'On the agent shortlist. Paul handles agents for now.');")
lines.push('')

for (const [title, owner, due, category, notes] of tasks) {
  const extra = owner ? `Suggested owner: ${owner}.` : ''
  const allNotes = [notes, extra, 'From the old tracker sheet.'].filter(Boolean).join(' ')
  lines.push(
    `INSERT INTO tasks (title, notes, state, category, due_date, source) VALUES (${q(title)}, ${q(allNotes)}, 'draft', ${q(category)}, ${q(due)}, 'tracker');`,
  )
}
lines.push('')
lines.push('-- NSW minimum standards checklist, as draft repair tasks to confirm with the agent.')
const checklist = [
  'Smoke alarms working and compliant',
  'Locks on external doors and accessible windows',
  'Water efficiency measures (needed to charge the tenant for water)',
  'Electricity, plumbing, hot water and drainage working',
  'Adequate ventilation and lighting in every room; bathroom privacy',
]
for (const title of checklist) {
  lines.push(
    `INSERT INTO tasks (title, notes, state, category, priority, source) VALUES (${q(title)}, 'NSW minimum rental standards. Confirm with the agent.', 'draft', 'Repairs', 'must', 'checklist');`,
  )
}
writeFileSync('migrations/0002_seed.sql', lines.join('\n') + '\n')
console.log(`Wrote ${tasks.length} tracker tasks and ${checklist.length} checklist tasks.`)
