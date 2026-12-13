// A light accent wash that deepens with each subtask level (Paul, 13 Dec 2026), shared by the Tasks
// outline and the Gantt so levels read the same everywhere. Level 1 stays plain.
export const LEVEL_SHADE: Record<number, string> = {
  1: '',
  2: 'bg-linear-to-r from-accent/10 to-accent/3',
  3: 'bg-linear-to-r from-accent/20 to-accent/6',
}
/** The same wash, flat, for wide areas such as Gantt lanes. */
export const LANE_SHADE: Record<number, string> = { 1: '', 2: 'bg-accent/4', 3: 'bg-accent/8' }
