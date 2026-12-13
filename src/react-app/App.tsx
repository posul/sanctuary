// Layout: a sidebar on the Mac, a bottom bar on the phone (Home, Tasks, Gantt, House, More).
import { useEffect, useState } from 'react'
import type { IconName } from './components/Icon'
import { Icon } from './components/Icon'
import { TaskPanel } from './components/TaskPanel'
import { BuildTag, UpdatePrompt } from './components/UpdatePrompt'
import { ConfirmHost, Toast } from './components/ui'
import { Admin } from './screens/Admin'
import { Contacts } from './screens/Contacts'
import { Costs } from './screens/Costs'
import { Decisions } from './screens/Decisions'
import { Gantt } from './screens/Gantt'
import { Home } from './screens/Home'
import { House } from './screens/House'
import { Login } from './screens/Login'
import { Settings } from './screens/Settings'
import { Tasks } from './screens/Tasks'
import { Trips } from './screens/Trips'
import type { Page } from './store/app'
import { useApp } from './store/app'
import { Avatar } from './components/ui'

const NAV: { page: Page; label: string; icon: IconName }[] = [
  { page: 'home', label: 'Home', icon: 'home' },
  { page: 'tasks', label: 'Tasks', icon: 'tasks' },
  { page: 'gantt', label: 'Gantt', icon: 'gantt' },
  { page: 'house', label: 'House', icon: 'house' },
  { page: 'trips', label: 'Trips', icon: 'trips' },
  { page: 'costs', label: 'Costs', icon: 'costs' },
  { page: 'contacts', label: 'Contacts', icon: 'contacts' },
  { page: 'decisions', label: 'Decisions', icon: 'decisions' },
  { page: 'settings', label: 'Settings', icon: 'settings' },
  { page: 'admin', label: 'Admin', icon: 'admin' },
]
const PHONE_BAR: Page[] = ['home', 'tasks', 'gantt', 'house']

const SCREENS: Record<Page, () => React.JSX.Element> = { home: Home, tasks: Tasks, gantt: Gantt, house: House, trips: Trips, costs: Costs, contacts: Contacts, decisions: Decisions, settings: Settings, admin: Admin }

export default function App() {
  const { data, signedOut, page, go, openTask, load } = useApp()
  const [more, setMore] = useState(false)
  useEffect(() => {
    void load()
    const onFocus = () => document.visibilityState === 'visible' && void useApp.getState().load()
    document.addEventListener('visibilitychange', onFocus)
    return () => document.removeEventListener('visibilitychange', onFocus)
  }, [load])

  if (signedOut) return <><Login /><Toast /></>
  if (!data) return <p className="empty p-8">Loading Sanctuary…</p>

  const nav = NAV.filter((n) => n.page !== 'admin' || data.me.is_admin)
  const drafts = data.tasks.filter((t) => t.state === 'draft').length
  const Screen = SCREENS[page]
  const dev = __APP_ENV__ !== 'production'
  const badge = (p: Page) => p === 'tasks' && drafts > 0 && <span className="ml-auto rounded-full bg-warn-soft px-1.5 text-tiny font-bold text-warn">{drafts}</span>

  return (
    <div className="min-h-dvh bg-bg text-ink desk:flex">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line bg-surface px-3 py-5 desk:flex">
        <button onClick={() => go('home')} className="mb-6 flex items-center gap-2 px-2 text-left">
          <img src="/favicon.svg" alt="" className="size-8" />
          <span><span className="block text-xl font-semibold">Sanctuary</span>{dev && <span className="rounded bg-warn-soft px-1.5 text-tiny font-bold text-warn">DEV</span>}</span>
        </button>
        <nav className="flex flex-col gap-0.5">
          {nav.map((n) => (
            <button key={n.page} onClick={() => go(n.page)} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-left ${page === n.page ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-accent-soft hover:text-ink'}`}>
              <Icon name={n.icon} /> {n.label} {badge(n.page)}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-0.5 px-3">
          <button className="flex items-center gap-2 rounded text-note text-muted hover:text-ink" onClick={() => useApp.getState().go('settings')} title="Your photo, password and theme"><Avatar person={data.people.find((p) => p.id === data.me.id)} />{data.me.name}</button>
          <BuildTag className="block" />
        </div>
      </aside>

      <main className="mx-auto w-full max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28 desk:px-8 desk:py-8">
        {dev && <span className="mb-2 inline-block rounded bg-warn-soft px-1.5 text-tiny font-bold text-warn desk:hidden">DEV</span>}
        <Screen />
      </main>

      <nav className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex justify-around rounded-3xl border border-line bg-surface/90 px-1 py-1.5 shadow-lg backdrop-blur desk:hidden">
        {PHONE_BAR.map((p) => {
          const n = NAV.find((x) => x.page === p)!
          return (
            <button key={p} onClick={() => { setMore(false); go(p) }} className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1 text-label ${page === p && !more ? 'text-accent' : 'text-muted'}`}>
              <Icon name={n.icon} /> {n.label}
              {p === 'tasks' && drafts > 0 && <span className="absolute top-0 right-[22%] rounded-full bg-warn px-1 text-tiny font-bold text-white">{drafts}</span>}
            </button>
          )
        })}
        <button onClick={() => setMore(!more)} className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1 text-label ${more || !PHONE_BAR.includes(page) ? 'text-accent' : 'text-muted'}`}>
          <Icon name="chevron" className="size-5 -rotate-90" /> More
        </button>
      </nav>
      {more && (
        <div className="fixed inset-0 z-20 bg-ink/20 desk:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-3 bottom-24 rounded-3xl border border-line bg-surface p-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {nav.filter((n) => !PHONE_BAR.includes(n.page)).map((n) => (
              <button key={n.page} onClick={() => { setMore(false); go(n.page) }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-accent-soft">
                <Icon name={n.icon} /> {n.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {openTask !== null && <TaskPanel key={openTask} />}
      <UpdatePrompt pageKey={`${page}/${useApp.getState().pageArg ?? ''}`} />
      <ConfirmHost />
      <Toast />
    </div>
  )
}
