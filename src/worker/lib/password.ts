// Salted PBKDF2-SHA256 password hashes: "pbkdf2$<iterations>$<salt b64>$<hash b64>".
// 100,000 iterations is the most the Workers runtime allows. scripts/user.ts uses the same format.
const ITERATIONS = 100_000

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(await derive(password, salt, ITERATIONS))}`
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  // Still spend the time when there is no user, so timing doesn't reveal which usernames exist.
  const [scheme, iter, salt, hash] = (stored ?? 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$').split('$')
  if (scheme !== 'pbkdf2') return false
  const got = await derive(password, unb64(salt), Number(iter))
  const want = unb64(hash ?? '')
  if (!stored || want.length !== got.length) return false
  let diff = 0
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i]
  return diff === 0
}

export const PASSWORD_MIN = 12
export const passwordProblem = (p: unknown): string | null =>
  typeof p !== 'string' || p.length < PASSWORD_MIN ? `Use at least ${PASSWORD_MIN} characters.` : null
