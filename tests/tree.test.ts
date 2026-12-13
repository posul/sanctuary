import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelOf, orderTree, parentProblem, scheduleTree } from '../src/shared/tree.ts'

const n = (id: number, parent_id: number | null = null) => ({ id, parent_id })

test('levels and the three-level limit', () => {
  const tasks = [n(1), n(2, 1), n(3, 2), n(4)]
  assert.equal(levelOf(3, tasks), 3)
  assert.equal(parentProblem(null, 2, tasks), null) // new sub-subtask
  assert.match(parentProblem(null, 3, tasks)!, /3 levels/)
  assert.match(parentProblem(4, 2, [...tasks, n(5, 4)])!, /3 levels/) // 4 has a child, so it can't go two deep
  assert.match(parentProblem(1, 3, tasks)!, /own subtasks/)
  assert.match(parentProblem(1, 1, tasks)!, /itself/)
})

test('tree order puts subtasks under their parent', () => {
  const order = orderTree([n(3, 1), n(1), n(2), n(4, 3)]).map((x) => `${x.task.id}:${x.level}`)
  assert.deepEqual(order, ['1:1', '3:2', '4:3', '2:1'])
})

test('a summary spans its subtasks and dependencies pass through it', () => {
  const t = (id: number, parent_id: number | null, extra: object = {}) => ({ id, parent_id, start_date: null, due_date: null, duration_days: 1, depends_on: [] as number[], ...extra })
  const r = scheduleTree(
    [
      t(1, null, { start_date: '2027-01-01' }), // A
      t(2, null), // summary B, waits for A
      t(3, 2, { duration_days: 2 }),
      t(4, 2, { depends_on: [3] }),
      t(5, null, { depends_on: [2] }), // waits for all of B
    ].map((x) => (x.id === 2 ? { ...x, depends_on: [1] } : x)),
    { today: '2027-01-01' },
  )
  assert.equal(r.tasks.get(3)!.start, '2027-01-02')
  assert.equal(r.tasks.get(2)!.start, '2027-01-02')
  assert.equal(r.tasks.get(2)!.finish, '2027-01-04')
  assert.equal(r.tasks.get(5)!.start, '2027-01-05')
  assert.ok(r.summaries.has(2))
})
