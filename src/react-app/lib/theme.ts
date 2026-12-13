// Light, dark(ish) or follow the Mac/iPhone setting. Kept per device in localStorage and applied
// before the first render (main.tsx) so there is no flash.
export type Theme = 'light' | 'dark' | 'system'
export const THEME_LABEL: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'Match this device' }
const KEY = 'sanctuary-theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

export const getTheme = (): Theme => {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

export function applyTheme(theme = getTheme()) {
  const dark = theme === 'dark' || (theme === 'system' && media().matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161b17' : '#f1f2ec')
}

export function setTheme(theme: Theme) {
  if (theme === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, theme)
  applyTheme(theme)
}

/** Follow the device when it switches between light and dark (only matters for "Match this device"). */
export function watchSystemTheme() {
  media().addEventListener('change', () => getTheme() === 'system' && applyTheme())
}
