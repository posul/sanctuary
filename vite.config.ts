import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { execSync } from 'node:child_process'
import { VitePWA } from 'vite-plugin-pwa'

// Build stamp shown in Settings, in Sydney time, so "is this the new build?" is easy to answer.
const parts = new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Sydney',
  year: '2-digit',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}).formatToParts(new Date())
const part = (type: string) => {
  const v = parts.find((p) => p.type === type)?.value ?? '00'
  return type === 'hour' && v === '24' ? '00' : v
}
const BUILD_ID = `${part('year')}${part('month')}${part('day')}_${part('hour')}${part('minute')}`
const BUILD_TIME = new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Sydney',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
}).format(new Date())
const BUILD_SHA = (() => {
  const fromCi = process.env.GITHUB_SHA?.slice(0, 7)
  if (fromCi) return fromCi
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'local'
  }
})()

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __BUILD_SHA__: JSON.stringify(BUILD_SHA),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
    __APP_ENV__: JSON.stringify(process.env.VITE_APP_ENV ?? 'production'),
  },
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Sanctuary',
        short_name: 'Sanctuary',
        description: 'Getting 3 Sanctuary Place ready to sell or rent',
        start_url: '/',
        display: 'standalone',
        background_color: '#f1f2ec',
        theme_color: '#f1f2ec',
        icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      workbox: {
        // The new worker takes over open pages at once, so a refresh always lands on the new build.
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/api\//, /^\/authorize/, /^\/oauth\//, /^\/mcp/, /^\/\.well-known\//],
      },
    }),
  ],
})
