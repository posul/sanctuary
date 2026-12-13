import { useState } from 'react'
import type { Outcome } from '../../shared/types'
import { OUTCOME_LABEL } from '../../shared/types'
import { Button, Field, PageTitle } from '../components/ui'
import { BuildTag } from '../components/UpdatePrompt'
import { api } from '../lib/api'
import { checkForUpdate } from '../lib/appUpdate'
import { getTheme, setTheme, THEME_LABEL, type Theme } from '../lib/theme'

import { save, useApp } from '../store/app'
import { DateInput } from '../components/DateInput'
import { AvatarPicker } from '../components/AvatarPicker'

export function Settings() {
  const data = useApp((s) => s.data!)
  const say = useApp((s) => s.say)
  const p = data.project
  const [proj, setProj] = useState({ name: p.name, address: p.address, target_date: p.target_date ?? '', outcome: p.outcome, notes: p.notes ?? '' })
  const [pw, setPw] = useState({ current: '', next: '', again: '' })
  const [theme, setThemeState] = useState<Theme>(getTheme)
  const [checking, setChecking] = useState(false)
  const checkUpdate = async () => {
    setChecking(true)
    const r = await checkForUpdate().catch(() => 'current' as const)
    setChecking(false)
    if (r === 'current') say('You have the latest version.')
  }
  const changed = proj.name !== p.name || proj.address !== p.address || proj.target_date !== (p.target_date ?? '') || proj.outcome !== p.outcome || proj.notes !== (p.notes ?? '')

  const saveProject = async () => {
    const ok = await save(() => api.patch('/project', { ...proj, target_date: proj.target_date || null, notes: proj.notes.trim() || null }))
    if (ok) say('Saved.')
  }
  const changePassword = async () => {
    if (pw.next !== pw.again) return say('The two new passwords are different.')
    const ok = await save(() => api.post('/auth/password', { current: pw.current, next: pw.next }))
    if (ok) {
      setPw({ current: '', next: '', again: '' })
      say('Password changed. Your other devices are signed out.')
    }
  }
  const signOut = async () => {
    await api.post('/auth/logout')
    useApp.setState({ signedOut: true, data: null })
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageTitle title="Settings" />
      <section className="card space-y-4 p-4">
        <h2 className="text-lg font-semibold">The project</h2>
        <Field label="Name"><input className="field" value={proj.name} onChange={(e) => setProj({ ...proj, name: e.target.value })} /></Field>
        <Field label="Address"><input className="field" value={proj.address} onChange={(e) => setProj({ ...proj, address: e.target.value })} /></Field>
        <Field label="Sell or rent">
          <select className="field max-w-xs" value={proj.outcome} onChange={(e) => setProj({ ...proj, outcome: e.target.value as Outcome })}>
            {(Object.keys(OUTCOME_LABEL) as Outcome[]).map((k) => <option key={k} value={k}>{OUTCOME_LABEL[k]}</option>)}
          </select>
        </Field>
        <p className="text-note text-muted">The prep is the same either way. This only changes labels, and which tasks still apply.</p>
        <Field label="Ready by: listing or lease start (leave empty until there is one)">
          <DateInput className="field max-w-xs" value={proj.target_date} onChange={(v) => setProj({ ...proj, target_date: v })} />
        </Field>
        <p className="text-note text-muted">The target shows as a line on the Gantt chart and warns when the critical path runs past it. It never moves task dates.</p>
        <Field label="Notes"><textarea className="field min-h-20" value={proj.notes} onChange={(e) => setProj({ ...proj, notes: e.target.value })} /></Field>
        <Button variant="primary" disabled={!changed || !proj.name.trim() || !proj.address.trim()} onClick={() => void saveProject()}>Save</Button>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-lg font-semibold">Your photo</h2>
        <AvatarPicker person={data.me} self />
      </section>
      <section className="card space-y-4 p-4">
        <h2 className="text-lg font-semibold">Your password</h2>
        <p className="text-sm text-muted">Signed in as <strong>{data.me.username}</strong>. At least 12 characters; a short sentence works well.</p>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void changePassword() }}>
          <input type="text" autoComplete="username" value={data.me.username} hidden readOnly />
          <Field label="Current password"><input type="password" autoComplete="current-password" className="field" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New password"><input type="password" autoComplete="new-password" className="field" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <Field label="New password again"><input type="password" autoComplete="new-password" className="field" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></Field>
          <Button type="submit" variant="primary" disabled={!pw.current || pw.next.length < 12}>Change password</Button>
        </form>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-lg font-semibold">Claude</h2>
        <p className="text-sm">
          To let Claude read and help with the plan, add a custom connector in Claude (Settings, Connectors) with this address, then sign in with your own Sanctuary username and password:
        </p>
        <code className="block rounded-lg bg-accent-soft px-3 py-2 text-sm break-all">{location.origin}/mcp</code>
        <p className="text-note text-muted">Tick "Allow changes" only if you want Claude to add draft tasks, costs and contacts. Everything Claude adds starts as a draft for review.</p>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-lg font-semibold">This device</h2>
        <div className="space-y-2">
          <span className="section-label block">Theme</span>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(THEME_LABEL) as Theme[]).map((t) => (
              <button key={t} onClick={() => { setTheme(t); setThemeState(t) }} className={`rounded-full border px-3 py-1 text-sm ${theme === t ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-field text-muted'}`}>
                {THEME_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <BuildTag className="text-sm" />
          {__APP_ENV__ !== 'production' && <span>({__APP_ENV__})</span>}
          <Button size="sm" onClick={() => void checkUpdate()} disabled={checking}>{checking ? 'Checking…' : 'Check for updates'}</Button>
        </div>
        <Button onClick={() => void signOut()}>Sign out</Button>
      </section>
    </div>
  )
}
