/** Same as Tripper (posul/tripper lib/appUpdate.ts).
 * "Check for updates" in Settings, and the quiet check on every page change (`UpdatePrompt`). A home-screen app on iPhone resumes from memory without
 * reloading, so the browser never looks for a new service worker and the phone can sit on an
 * old build for days. This asks for one now and reloads onto it.
 *
 * Two cases count as "there's a newer build":
 *  - the browser finds a new sw.js (it skips waiting and claims the page, so we wait for it to
 *    activate, then reload), or
 *  - a new worker already took over earlier but this page is still running the old bundle —
 *    the index.html it would serve points at a different entry script than the one running.
 */
export type UpdateResult = 'reloading' | 'current'

const ENTRY_SCRIPT = /<script[^>]*type="module"[^>]*src="([^"]+)"/

function runningEntryScript(): string | null {
  return document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? null
}

async function latestEntryScript(): Promise<string | null> {
  const res = await fetch('/', { cache: 'no-store' })
  if (!res.ok) return null
  return ENTRY_SCRIPT.exec(await res.text())?.[1] ?? null
}

function waitUntilActive(worker: ServiceWorker, timeoutMs = 5000): Promise<void> {
  return new Promise((resolve) => {
    if (worker.state === 'activated') return resolve()
    const timer = setTimeout(resolve, timeoutMs)
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        clearTimeout(timer)
        resolve()
      }
    })
  })
}

/** A newer build than the one running: a new sw.js still on its way in, or one already in place. */
export interface PendingUpdate {
  worker: ServiceWorker | null
}

/** Looks for a newer build without reloading. Null when this page is already the latest. */
export async function findUpdate(): Promise<PendingUpdate | null> {
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  if (reg) {
    await reg.update()
    const incoming = reg.installing ?? reg.waiting
    if (incoming) return { worker: incoming }
  }
  const [running, latest] = [runningEntryScript(), await latestEntryScript()]
  if (running && latest && running !== latest) return { worker: null }
  return null
}

const RELOADED_KEY = 'sanctuary-update-reloaded-at'

/** True for a couple of minutes after an update reload, so a build that is still settling in
 *  (a deploy in progress, a worker still installing) can't put the refresh prompt in a loop. */
export function justUpdated(): boolean {
  const at = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0)
  return Date.now() - at < 2 * 60_000
}

/** Waits briefly for the new service worker to take over (it skips waiting), then reloads onto the
 *  new build. Always reloads within about five seconds, whatever the worker does. */
export async function applyUpdate(update: PendingUpdate): Promise<void> {
  sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
  if (update.worker) await waitUntilActive(update.worker)
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined
  reg?.waiting?.postMessage({ type: 'SKIP_WAITING' })
  window.location.reload()
}

export async function checkForUpdate(): Promise<UpdateResult> {
  const update = await findUpdate()
  if (!update) return 'current'
  await applyUpdate(update)
  return 'reloading'
}
