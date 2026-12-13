// Create the first admin, or reset someone's password from the command line (after that, use Admin in the app).
//
//   npm run user -- --username you@example.com --name Paul [--target local|dev|prod]
//
// Asks for the password (not shown, never in shell history). Hashes it the same way as the Worker
// (src/worker/lib/password.ts) and writes it with `wrangler d1 execute`. An existing username keeps
// its details and gets the new password; every session of theirs ends.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { isUsername } from '../src/shared/types.ts'
import { hashPassword, passwordProblem } from '../src/worker/lib/password.ts'

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1] ?? '']] : acc), []),
)
const username = String(args.username ?? '').trim().toLowerCase()
const name = String(args.name ?? '').trim() || username
const email = String(args.email ?? '').trim() || (username.includes('@') ? username : null)
const target = args.target ?? 'local'
if (!isUsername(username) || !['local', 'dev', 'prod'].includes(target)) {
  console.error('Usage: npm run user -- --username you@example.com --name Paul [--target local|dev|prod]')
  process.exit(1)
}

function ask(prompt: string): Promise<string> {
  if (process.env.SANCTUARY_PASSWORD) return Promise.resolve(process.env.SANCTUARY_PASSWORD)
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream }
  let muted = false
  out._writeToOutput = (s) => (muted ? undefined : out.output.write(s))
  return new Promise((resolve) => {
    rl.question(prompt, (a) => {
      rl.close()
      process.stdout.write('\n')
      resolve(a)
    })
    muted = true
  })
}

const password = await ask(`Password for ${username} (12+ characters): `)
const problem = passwordProblem(password)
if (problem) {
  console.error(problem)
  process.exit(1)
}
const hash = await hashPassword(password)
const q = (v: string | null) => (v === null ? 'NULL' : `'${v.replace(/'/g, "''")}'`)
const sql = `INSERT INTO people (name, username, email, password_hash, is_admin, colour)
VALUES (${q(name)}, ${q(username)}, ${q(email)}, ${q(hash)}, 1, 'c1')
ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash, active = 1, session_epoch = session_epoch + 1;`

const dir = mkdtempSync(join(tmpdir(), 'sanctuary-user-'))
const file = join(dir, 'user.sql')
writeFileSync(file, sql, { mode: 0o600 })
const db = target === 'dev' ? 'sanctuary-db-dev' : 'sanctuary-db'
const where = target === 'local' ? ['--local'] : target === 'dev' ? ['--remote', '--env', 'dev'] : ['--remote']
try {
  execFileSync('npx', ['wrangler', 'd1', 'execute', db, ...where, '--file', file, '--yes'], { stdio: 'inherit' })
  console.log(`\n${username} can now sign in (${target}).`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
