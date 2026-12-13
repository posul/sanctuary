// One pattern for editing any simple record (trip, cost, contact, decision, link, room): a Panel with
// fields, Save, and Delete that always confirms. A PATCH carries the version it opened with.
import type { ReactNode } from 'react'
import { useState } from 'react'
import { api } from '../lib/api'
import { confirmDialog } from '../lib/confirm'
import { save } from '../store/app'
import { EditedBy, Button, Panel } from './ui'

interface Versioned { id: number; version: number; last_edited_by: number | null; last_edited_at: string | null }

export function EditPanel<R extends Versioned>({
  title, path, record, body, onClose, valid = true, children, deleteLabel = 'Delete', onSaved,
}: {
  title: string
  path: string
  record: R | null
  body: () => Record<string, unknown>
  onClose: () => void
  valid?: boolean
  children: ReactNode
  deleteLabel?: string
  onSaved?: (row: { id: number }) => void
}) {
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const out = record
      ? await save((force) => api.patch<{ id: number }>(`${path}/${record.id}`, { ...body(), version: record.version, force }))
      : await save(() => api.post<{ id: number }>(path, body()))
    setBusy(false)
    if (out) {
      onSaved?.(out)
      onClose()
    }
  }
  const remove = async () => {
    if (!record || !(await confirmDialog(`${deleteLabel} "${title.replace(/^Edit /, '')}"? This cannot be undone.`, { confirmLabel: deleteLabel, danger: true }))) return
    if (await save(() => api.del(`${path}/${record.id}`))) onClose()
  }
  return (
    <Panel
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={submit} disabled={!valid || busy}>{record ? 'Save' : 'Add'}</Button>
          <Button onClick={onClose}>Cancel</Button>
          {record && <Button variant="danger" className="ml-auto" onClick={remove}>{deleteLabel}</Button>}
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); if (valid) void submit() }} className="space-y-4">
        {children}
        <button type="submit" hidden />
      </form>
      {record && <EditedBy by={record.last_edited_by} at={record.last_edited_at} of={{ type: path.slice(1).replace(/s$/, ''), id: record.id }} />}
    </Panel>
  )
}

