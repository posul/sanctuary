// Cloudflare Access check (defence in depth). When ACCESS_TEAM_DOMAIN and ACCESS_AUD are set, every
// /api request must carry a valid Cf-Access-Jwt-Assertion: Access signs it after the email one-time code.
// This stops anyone who finds a way round Access (e.g. the bare workers.dev URL) from reaching the API.
import type { Env } from '../env'

interface Jwk extends JsonWebKey { kid: string }
let cached: { at: number; keys: Jwk[] } | null = null

async function keys(team: string): Promise<Jwk[]> {
  if (cached && Date.now() - cached.at < 3_600_000) return cached.keys
  const res = await fetch(`${team.replace(/\/$/, '')}/cdn-cgi/access/certs`)
  if (!res.ok) throw new Error(`Access certs: ${res.status}`)
  const body = (await res.json()) as { keys: Jwk[] }
  cached = { at: Date.now(), keys: body.keys }
  return body.keys
}

const decode = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export const accessEnabled = (env: Env) => !!(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD)

/** Returns the signed-in email, or null if the token is missing or wrong. */
export async function verifyAccess(env: Env, request: Request): Promise<string | null> {
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token) return null
  const [h, p, s] = token.split('.')
  if (!h || !p || !s) return null
  try {
    const header = JSON.parse(new TextDecoder().decode(decode(h))) as { kid?: string; alg?: string }
    const payload = JSON.parse(new TextDecoder().decode(decode(p))) as { aud?: string | string[]; exp?: number; iss?: string; email?: string }
    if (header.alg !== 'RS256') return null
    const jwk = (await keys(env.ACCESS_TEAM_DOMAIN!)).find((k) => k.kid === header.kid)
    if (!jwk) return null
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(s), new TextEncoder().encode(`${h}.${p}`))
    if (!ok) return null
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
    if (!aud.includes(env.ACCESS_AUD)) return null
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null
    if (payload.iss && payload.iss.replace(/\/$/, '') !== env.ACCESS_TEAM_DOMAIN!.replace(/\/$/, '')) return null
    return payload.email ?? ''
  } catch {
    return null
  }
}
