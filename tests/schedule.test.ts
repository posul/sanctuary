import assert from 'node:assert/strict'
import { test } from 'node:test'
import { schedule, type ScheduleInput } from '../src/shared/schedule.ts'

const t = (id: number, o: Partial<ScheduleInput> = {}): ScheduleInput => ({ id, start_date: null, due_date: null, duration_days: 1, depends_on: [], ...o })

test('a chain is critical end to end, a side task has slack', () => {
  const r = schedule(
    [
      t(1, { start_date: '2027-01-01', duration_days: 3 }),
      t(2, { depends_on: [1], duration_days: 5 }),
      t(3, { start_date: '2027-01-01', duration_days: 2 }),
    ],
    { today: '2027-01-01' },
  )
  assert.equal(r.tasks.get(2)!.start, '2027-01-04')
  assert.equal(r.tasks.get(2)!.finish, '2027-01-08')
  assert.deepEqual(r.criticalIds.sort(), [1, 2])
  assert.equal(r.tasks.get(3)!.slack, 6)
  assert.equal(r.end, '2027-01-08')
})

test('a lease target later than the work gives everything slack', () => {
  const r = schedule([t(1, { start_date: '2027-01-01', duration_days: 3 })], { today: '2027-01-01', leaseTarget: '2027-01-11' })
  assert.equal(r.tasks.get(1)!.slack, 7)
  assert.deepEqual(r.criticalIds, [])
})

test('own dates before a dependency finishes are flagged', () => {
  const r = schedule([t(1, { start_date: '2027-01-05', duration_days: 3 }), t(2, { start_date: '2027-01-06', depends_on: [1] })], { today: '2027-01-01' })
  assert.equal(r.tasks.get(2)!.conflict, true)
})

test('done tasks are never critical', () => {
  const r = schedule([t(1, { start_date: '2027-01-01', done: true })], { today: '2027-01-01' })
  assert.deepEqual(r.criticalIds, [])
})

test('a dependency loop does not hang and is reported', () => {
  const r = schedule([t(1, { depends_on: [2] }), t(2, { depends_on: [1] })], { today: '2027-01-01' })
  assert.deepEqual(r.cycle.sort(), [1, 2])
  assert.equal(r.tasks.size, 2)
})
