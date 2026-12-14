// Drawn icons only (no emoji), as in Tripper.
const PATHS = {
  home: 'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  tasks: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  gantt: 'M4 5h8M7 10h10M10 15h9M4 20h16',
  trips: 'M3 17h18M5 17l2-6h10l2 6M8 11V7h8v4M7 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01',
  house: 'M4 10 12 4l8 6v10H4zM10 20v-6h4v6',
  costs: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 10v4M18 10v4',
  contacts: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 20c1.5-4 5-5 8-5s6.5 1 8 5',
  decisions: 'M5 12l4 4 10-10M5 20h14',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 12l2-1-1-3-2 .3-1.4-1.4.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6.8 7.4l-2-.4-1 3 2 1v2l-2 1 1 3 2-.3 1.4 1.4-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.4-1.4 2 .3 1-3z',
  admin: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12l5 5 9-10',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  trash: 'M5 7h14M10 11v6M14 11v6M7 7l1 13h8l1-13M9 7V4h6v3',
  chevron: 'M9 6l6 6-6 6',
  warn: 'M12 4 2 20h20zM12 10v4M12 17v.01',
  sub: 'M7 4v8a3 3 0 0 0 3 3h9M16 12l3 3-3 3',
  indent: 'M4 6h16M11 12h9M4 18h16M4 9.5l3 2.5-3 2.5',
  outdent: 'M4 6h16M11 12h9M4 18h16M7 9.5 4 12l3 2.5',
  company: 'M4 21V5h10v16M14 9h6v12M7 8h3M7 12h3M7 16h3M17 13h0.5M17 17h0.5M2 21h20',
  addBelow: 'M4 6h16M4 11h9M17 13v7M13.5 16.5h7',
  addSub: 'M5 4v6a3 3 0 0 0 3 3h3M17 10v8M13 14h8',
  grip: 'M9 5.5v1M15 5.5v1M9 11.5v1M15 11.5v1M9 17.5v1M15 17.5v1',
  details: 'M4 5h16v14H4zM14 5v14M16.5 9h1.5M16.5 12h1.5',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  )
}
