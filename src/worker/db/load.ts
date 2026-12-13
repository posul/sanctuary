// Reads that assemble the shapes in shared/types.ts (tasks with owners, links and contacts, etc.).
import type { Area, Contact, Cost, Decision, DocLink, Person, Photo, Project, Task, Trip } from '../../shared/types'

const PEOPLE_COLS = 'id, name, username, email, is_admin, active, colour'

export async function loadPeople(db: D1Database): Promise<Person[]> {
  return (await db.prepare(`SELECT ${PEOPLE_COLS} FROM people WHERE id <> 0 ORDER BY name`).all<Person>()).results
}

export async function loadTasks(db: D1Database, where = '1 = 1', binds: unknown[] = []): Promise<Task[]> {
  const [tasks, owners, links, contacts] = await db.batch([
    db.prepare(`SELECT * FROM tasks WHERE ${where} ORDER BY COALESCE(start_date, due_date, '9999'), id`).bind(...binds),
    db.prepare('SELECT task_id, person_id FROM task_owners'),
    db.prepare('SELECT task_id, depends_on_id FROM task_links'),
    db.prepare('SELECT task_id, contact_id FROM task_contacts'),
  ])
  const group = (rows: Record<string, number>[], key: string, val: string) => {
    const m = new Map<number, number[]>()
    for (const r of rows) m.set(r[key], [...(m.get(r[key]) ?? []), r[val]])
    return m
  }
  const o = group(owners.results as Record<string, number>[], 'task_id', 'person_id')
  const l = group(links.results as Record<string, number>[], 'task_id', 'depends_on_id')
  const c = group(contacts.results as Record<string, number>[], 'task_id', 'contact_id')
  return (tasks.results as Omit<Task, 'owners' | 'depends_on' | 'contacts'>[]).map((t) => ({
    ...t,
    owners: o.get(t.id) ?? [],
    depends_on: l.get(t.id) ?? [],
    contacts: c.get(t.id) ?? [],
  }))
}

export async function loadTask(db: D1Database, id: number): Promise<Task | null> {
  return (await loadTasks(db, 'id = ?', [id]))[0] ?? null
}

export async function loadTrips(db: D1Database): Promise<Trip[]> {
  const [trips, people] = await db.batch([
    db.prepare('SELECT * FROM trips ORDER BY start_date'),
    db.prepare('SELECT trip_id, person_id FROM trip_people'),
  ])
  return (trips.results as Omit<Trip, 'people'>[]).map((t) => ({
    ...t,
    people: (people.results as { trip_id: number; person_id: number }[]).filter((p) => p.trip_id === t.id).map((p) => p.person_id),
  }))
}

export async function loadDecisions(db: D1Database): Promise<Decision[]> {
  const [rows, agreed] = await db.batch([
    db.prepare('SELECT * FROM decisions ORDER BY COALESCE(decided_on, created_at) DESC'),
    db.prepare('SELECT decision_id, person_id FROM decision_agreements'),
  ])
  return (rows.results as Omit<Decision, 'agreed_by'>[]).map((d) => ({
    ...d,
    agreed_by: (agreed.results as { decision_id: number; person_id: number }[]).filter((a) => a.decision_id === d.id).map((a) => a.person_id),
  }))
}

export async function loadAll(db: D1Database) {
  const [project, areas, costs, contacts, photos, links] = await db.batch([
    db.prepare('SELECT * FROM project WHERE id = 1'),
    db.prepare('SELECT * FROM areas ORDER BY sort_order, name'),
    db.prepare('SELECT * FROM costs ORDER BY date DESC, id DESC'),
    db.prepare('SELECT * FROM contacts ORDER BY name'),
    db.prepare('SELECT id, content_type, size, note, area_id, task_id, cost_id, created_by, created_at, last_edited_by, last_edited_at FROM photos ORDER BY created_at DESC'),
    db.prepare('SELECT * FROM doc_links ORDER BY kind, title'),
  ])
  const [people, tasks, trips, decisions] = await Promise.all([loadPeople(db), loadTasks(db), loadTrips(db), loadDecisions(db)])
  return {
    project: project.results[0] as unknown as Project,
    people,
    areas: areas.results as unknown as Area[],
    trips,
    tasks,
    costs: costs.results as unknown as Cost[],
    contacts: contacts.results as unknown as Contact[],
    photos: photos.results as unknown as Photo[],
    decisions,
    links: links.results as unknown as DocLink[],
  }
}
