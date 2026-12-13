// Generic insert / versioned update / delete for the editable tables, as D1 statements so a change and
// its audit row can go in one batch. Table and field names come only from validate.ts SCHEMAS.
import { SCHEMAS } from './validate'

export const now = () => new Date().toISOString()

const assertTable = (table: string) => {
  if (!SCHEMAS[table]) throw new Error(`Unknown table ${table}`)
}

export function insertStmt(db: D1Database, table: string, data: Record<string, unknown>, editorId: number, extra: Record<string, unknown> = {}) {
  assertTable(table)
  const row = { ...data, ...extra, created_by: editorId, last_edited_by: editorId, last_edited_at: now() }
  const cols = Object.keys(row)
  return db
    .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`)
    .bind(...cols.map((c) => row[c as keyof typeof row] ?? null))
}

/** Update with an optimistic version check (version = null skips it). Returns the statement; 0 rows changed = conflict. */
export function updateStmt(db: D1Database, table: string, id: number, data: Record<string, unknown>, editorId: number, version: number | null) {
  assertTable(table)
  const cols = Object.keys(data)
  const sets = [...cols.map((c) => `${c} = ?`), 'version = version + 1', 'last_edited_by = ?', 'last_edited_at = ?']
  const where = version === null ? 'id = ?' : 'id = ? AND version = ?'
  return db
    .prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE ${where}`)
    .bind(...cols.map((c) => data[c] ?? null), editorId, now(), id, ...(version === null ? [] : [version]))
}

export async function getRow<T>(db: D1Database, table: string, id: number): Promise<T | null> {
  assertTable(table)
  return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first<T>()
}
