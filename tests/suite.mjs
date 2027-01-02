// What every suite shares: the pinned toolchain, a free port, and a cleanup that leaves nothing running.
// In the Lab: never, because it is a part of other suites
import { execFileSync } from 'node:child_process'
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

/// The pinned compiler, or the one `BLOOD` names, as in scripts/check.sh. Lovablood itself wants its folder.
const named = process.env.BLOOD || join(process.env.HOME, '.blood/toolchains/v0.0.30/blood')
export const blood = realpathSync(execFileSync('sh', ['-c', 'command -v "$0"', named], { encoding: 'utf8' }).trim())
export const toolchain = dirname(blood)
// A suite that passes `process.env` on passes these on too.
Object.assign(process.env, { BLOOD: blood, BLOOD_TOOLCHAIN: 'local', LOVABLOOD_TOOLCHAIN: toolchain })

/// A PATH with a Claude Code that is only there and never answers, for what the studio offers only when this computer has an AI.
export function pathWithClaude(home) {
  const bin = join(home, 'only-there')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  return `${bin}:${process.env.PATH}`
}

/// Chooses a model on the page Models, by its exact name, and goes back to the box.
export async function chooseModel(page, provider, model) {
  await page.getByRole('button', { name: 'Models', exact: true }).click()
  await page.getByRole('button', { name: provider, exact: true }).click()
  const search = page.getByLabel('Search models and providers')
  await search.fill(model)
  await search.press('Enter')
  await page.locator('.model-row.on').waitFor()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.locator('[data-key=draft]').waitFor()
}

const taken = new Set()
/// A port nobody listens on. The range is below the ones systems give to outgoing connections, and
/// has none that browsers refuse.
export async function freePort() {
  for (;;) {
    const port = 20000 + Math.floor(Math.random() * 12000)
    if (taken.has(port)) continue
    taken.add(port)
    const free = await new Promise(done => {
      const probe = createServer().on('error', () => done(false))
      probe.listen(port, '0.0.0.0', () => probe.close(() => done(true)))
    })
    if (free) return port
  }
}

// A zombie has ended. It only waits for its parent to notice.
function processes() {
  const out = execFileSync('ps', ['-A', '-ww', '-o', 'pid=,ppid=,pgid=,stat=,args='], { encoding: 'utf8', maxBuffer: 1 << 26 })
  return out.split('\n').map(l => l.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).filter(m => m && m[4][0] !== 'Z')
    .map(m => ({ pid: +m[1], parent: +m[2], group: +m[3], args: m[5] })).filter(p => p.pid !== process.pid)
}

// Workers have sessions of their own and outlive the server, but their arguments name the suite's
// folder. The clock's name the server. Everything else descends from one of these.
function add(ours, home) {
  const all = processes(), before = ours.size, above = new Set()
  // Whoever started the suite is never part of it, whatever its arguments say.
  for (let up = process.ppid; up && !above.has(up);) { above.add(up); up = all.find(p => p.pid === up)?.parent }
  const belongs = p => !above.has(p.pid) && (ours.has(p.parent) || ours.has(p.group) || p.args.includes(home) || ours.has(Number(p.args.match(/ clock (\d+)$/)?.[1])))
  for (let size = -1; size !== ours.size;) { size = ours.size; for (const p of all) if (belongs(p)) ours.add(p.pid) }
  return { grew: ours.size > before, alive: all.filter(p => ours.has(p.pid)) }
}

const signal = (pid, name) => { try { process.kill(pid, name) } catch (e) { if (e.code !== 'ESRCH') throw e } }

/// Whether `home` can only be one suite's folder. Every process has an empty text in its arguments, so
/// a missing or a wide one would end them all.
export const isOwnFolder = home => typeof home === 'string' && home.startsWith(join(tmpdir(), 'lovablood-')) && home.length > join(tmpdir(), 'lovablood-').length + 5

/// Ends what the suite started, given as child processes or pids, with all their workers. Returns once they are gone.
export async function endAll(home, started) {
  if (!isOwnFolder(home)) throw new Error('not a suite\'s own folder: ' + home)
  const ours = new Set(started.map(p => p?.pid ?? p).filter(Boolean))
  // Held still first, so that nothing new begins while the list is made.
  let found, left
  do { found = add(ours, home); for (const p of found.alive) signal(p.pid, 'SIGSTOP') } while (found.grew)
  for (let i = 0; i < 200; i++) {
    left = add(ours, home).alive
    if (!left.length) return
    for (const p of left) signal(p.pid, 'SIGKILL')
    await new Promise(r => setTimeout(r, 50))
  }
  throw new Error('still running: ' + left.map(p => `${p.pid} ${p.args}`).join(', '))
}

/// The end of a suite, for its `finally`: closes what has a `close`, ends the processes, deletes the folder.
/// It never throws, so that a suite that fails prints its own error. A failed cleanup still fails the suite.
export async function cleanUp(home, started, ...open) {
  const tidy = async run => { try { await run() } catch (e) { console.error('The cleanup failed:', e); process.exitCode = 1 } }
  for (const o of open) if (o) await tidy(() => { o.closeAllConnections?.(); return o.close() })
  await tidy(async () => { await endAll(home, started); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) })
}
