// Looks for a newer build when the app opens and each time the page changes (at most once a minute)
// and offers to refresh onto it, as Tripper does. A home-screen app on iPhone can otherwise sit on
// an old build for days. "Later" keeps quiet until the app is next opened; Settings → Check for
// updates still works.
import { useEffect, useRef, useState } from 'react'
import { applyUpdate, findUpdate, justUpdated, type PendingUpdate } from '../lib/appUpdate'
import { Button } from './ui'

const MIN_GAP_MS = 60_000

export function UpdatePrompt({ pageKey }: { pageKey: string }) {
  const [update, setUpdate] = useState<PendingUpdate | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const lastCheck = useRef(0)

  useEffect(() => {
    // Just reloaded onto an update: don't ask again straight away (that was the refresh loop Paul hit).
    if (update || dismissed || !navigator.onLine || import.meta.env.DEV || justUpdated()) return
    const now = Date.now()
    if (now - lastCheck.current < MIN_GAP_MS) return
    lastCheck.current = now
    let live = true
    findUpdate()
      .then((found) => live && found && setUpdate(found))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [pageKey, update, dismissed])

  if (!update || dismissed) return null
  const refresh = async () => {
    setRefreshing(true)
    await applyUpdate(update)
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 desk:items-center">
      <div role="dialog" aria-labelledby="update-title" className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl">
        <h2 id="update-title" className="text-lg font-semibold">A new version of Sanctuary is ready</h2>
        <p className="mt-1 text-sm text-muted">Refresh to start using it. Anything you are in the middle of typing will be lost.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setDismissed(true)} disabled={refreshing}>Later</Button>
          <Button variant="primary" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? 'Updating…' : 'Refresh'}</Button>
        </div>
      </div>
    </div>
  )
}

/** The build stamp (Sydney time, like Tripper's), with the build time and commit on hover. */
export function BuildTag({ className = '' }: { className?: string }) {
  return (
    <span className={`font-mono text-tiny text-muted ${className}`} title={`Built ${__BUILD_TIME__} · ${__BUILD_SHA__}`}>
      Version {__BUILD_ID__}
    </span>
  )
}
