import { useState } from 'react'
import { Button, Field } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../store/app'

export function Login() {
  const load = useApp((s) => s.load)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      await api.post('/auth/login', { username, password })
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  return (
    <div className="grid min-h-dvh place-items-center bg-bg p-6">
      <form className="card w-full max-w-sm space-y-4 p-6 shadow-sm" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="space-y-1 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto size-12" />
          <h1 className="text-3xl font-semibold">Sanctuary</h1>
          <p className="text-sm text-muted">Getting Mum's house ready to sell or rent</p>
        </div>
        <Field label="Username or email"><input className="field" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus /></Field>
        <Field label="Password"><input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        <p className="text-center text-note text-muted">Forgotten your password? Ask whoever set up your account to reset it.</p>
      </form>
    </div>
  )
}
