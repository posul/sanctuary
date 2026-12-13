// Every fetch goes through here. Changes carry the X-Sanctuary header the Worker requires.
import type { Bootstrap } from '../../shared/types'

export class ApiError extends Error {
  status: number
  body: Record<string, unknown>
  constructor(status: number, body: Record<string, unknown>) {
    super(String(body.error ?? `Request failed (${status})`))
    this.status = status
    this.body = body
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'X-Sanctuary': '1', ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  })
  const data = res.headers.get('Content-Type')?.includes('application/json') ? await res.json() : {}
  if (!res.ok) throw new ApiError(res.status, data as Record<string, unknown>)
  return data as T
}

export const api = {
  get: <T,>(p: string) => call<T>('GET', p),
  post: <T,>(p: string, b?: unknown) => call<T>('POST', p, b ?? {}),
  patch: <T,>(p: string, b: unknown) => call<T>('PATCH', p, b),
  del: <T,>(p: string) => call<T>('DELETE', p),
  bootstrap: () => call<Bootstrap>('GET', '/bootstrap'),
}

export const photoUrl = (id: number) => `/api/photos/${id}/raw`
export const avatarUrl = (id: number, at: string) => `/api/people/${id}/avatar?v=${encodeURIComponent(at)}`
