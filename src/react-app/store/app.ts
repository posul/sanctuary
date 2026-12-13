// App state: the whole data set (small: three people, a few hundred records), the current page, and
// which task is open in the side panel. Every change reloads the data so all screens agree.
import { create } from 'zustand'
import type { Bootstrap } from '../../shared/types'
import { api, ApiError } from '../lib/api'
import { confirmDialog } from '../lib/confirm'

export type Page = 'home' | 'tasks' | 'gantt' | 'trips' | 'house' | 'costs' | 'contacts' | 'decisions' | 'settings' | 'admin'
export const PAGES: Page[] = ['home', 'tasks', 'gantt', 'trips', 'house', 'costs', 'contacts', 'decisions', 'settings', 'admin']

interface State {
  data: Bootstrap | null
  signedOut: boolean
  page: Page
  pageArg: number | null
  openTask: number | 'new' | null
  newTaskDefaults: Record<string, unknown>
  toast: string | null
  load: () => Promise<void>
  go: (page: Page, arg?: number | null) => void
  editTask: (id: number | 'new' | null, defaults?: Record<string, unknown>) => void
  say: (msg: string) => void
}

const fromPath = (): { page: Page; arg: number | null } => {
  const [, p, a] = location.pathname.split('/')
  const page = (PAGES as string[]).includes(p) ? (p as Page) : 'home'
  return { page, arg: a && /^\d+$/.test(a) ? Number(a) : null }
}

export const useApp = create<State>((set, get) => ({
  data: null,
  signedOut: false,
  ...(() => {
    const { page, arg } = fromPath()
    return { page, pageArg: arg }
  })(),
  openTask: null,
  newTaskDefaults: {},
  toast: null,
  load: async () => {
    try {
      set({ data: await api.bootstrap(), signedOut: false })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) set({ signedOut: true, data: null })
      else get().say((e as Error).message)
    }
  },
  go: (page, arg = null) => {
    const path = page === 'home' ? '/' : `/${page}${arg !== null ? `/${arg}` : ''}`
    if (location.pathname !== path) history.pushState(null, '', path)
    set({ page, pageArg: arg })
    window.scrollTo(0, 0)
  },
  editTask: (id, defaults = {}) => set({ openTask: id, newTaskDefaults: defaults }),
  say: (msg) => {
    set({ toast: msg })
    setTimeout(() => get().toast === msg && set({ toast: null }), 4000)
  },
}))

window.addEventListener('popstate', () => {
  const { page, arg } = fromPath()
  useApp.setState({ page, pageArg: arg })
})

/** Run a change, then reload. A 409 (someone else edited it) asks whether to overwrite. Returns the result or null. */
export async function save<T>(fn: (force: boolean) => Promise<T>): Promise<T | null> {
  const { say, load } = useApp.getState()
  try {
    const out = await fn(false)
    await load()
    return out
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      const ok = await confirmDialog('Someone else changed this since you opened it. Overwrite their change with yours?', { confirmLabel: 'Overwrite', danger: true })
      if (!ok) {
        await load()
        return null
      }
      const out = await fn(true)
      await load()
      return out
    }
    if (e instanceof ApiError && e.status === 401) useApp.setState({ signedOut: true })
    say((e as Error).message)
    return null
  }
}

/** A stable empty list for selectors, so a missing value doesn't re-render forever. */
export const NONE: never[] = []
