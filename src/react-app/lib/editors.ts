// Who made a change, in words. Never "someone" (Paul): a person's name; Claude with the person who
// connected it ("Claude (via Paul)"); "Claude (import)" for rows a migration loaded or changed (they
// are stamped with Claude's id 0 and have no connector record); a person since deleted from Admin
// leaves a blank stamp, shown as "a removed person".
import type { Bootstrap } from '../../shared/types'

export function editorName(data: Bootstrap, by: number | null | undefined, ref?: { type: string; id: number }): string {
  if (by == null) return 'A removed person'
  if (by !== 0) return data.people.find((p) => p.id === by)?.name ?? 'A removed person'
  if (!ref) return 'Claude'
  const via = data.claude_via.find((v) => v.type === ref.type && v.id === ref.id)
  if (!via) return 'Claude (import)'
  const who = data.people.find((p) => p.id === via.by)?.name
  return who ? `Claude (via ${who})` : 'Claude'
}
