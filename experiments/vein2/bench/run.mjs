// node run.mjs BROWSER SUITE ROUNDS NAME... : each name gets its turn in every pass, so a busier minute slows all. Results: results/*.jsonl
import { spawn } from 'node:child_process'
import { mkdirSync, appendFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { serve, here } from './server.mjs'
import { weather } from './weather.mjs'
const [browser, suite, rounds, ...names] = process.argv.slice(2), passes = +(process.env.PASSES ?? 3)
let got
const { server, origin } = await serve({ routes: { '/meteo/': weather }, onResult: r => got(r) })
mkdirSync(join(here, 'results'), { recursive: true })
const file = join(here, 'results', `${process.env.TAG ?? browser}-${suite}.jsonl`)
const wait = (ms, kill) => new Promise((done, bad) => { const t = setTimeout(() => { kill(); bad(new Error('no result in time')) }, ms); got = r => { clearTimeout(t); done(r) } })
const limit = 300000
async function once(url) {
  if (browser === 'chromium') {
    const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright')
    const b = await chromium.launch({ args: ['--js-flags=--expose-gc'] })
    try { const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const r = wait(limit, () => {}); p.on('pageerror', e => console.error('page:', e.message)); await p.goto(url); return { ...await r, version: b.version() } } finally { await b.close() }
  }
  const dir = mkdtempSync('/tmp/prof-')
  let p
  if (browser === 'firefox') {
    writeFileSync(join(dir, 'user.js'), ['browser.shell.checkDefaultBrowser', 'datareporting.policy.dataSubmissionEnabled', 'app.update.enabled', 'browser.aboutwelcome.enabled'].map(k => `user_pref("${k}", false);`).join('\n'))
    p = spawn('/tmp/browsers/ff/firefox/firefox', ['--headless', '--no-remote', '--profile', dir, '--width', '1280', '--height', '800', url], { stdio: 'ignore', env: { ...process.env, HOME: dir }, detached: true })
  } else p = spawn('xvfb-run', ['-a', '-s', '-screen 0 1280x900x24', '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', '--geometry=1280x800', url], { stdio: 'ignore', env: { ...process.env, HOME: dir, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', LIBGL_ALWAYS_SOFTWARE: '1', NO_PROXY: '127.0.0.1', http_proxy: '', https_proxy: '' }, detached: true })
  const end = () => { try { process.kill(-p.pid, 'SIGTERM') } catch {} }
  try { return await wait(limit, end) } finally { end(); await new Promise(r => setTimeout(r, 400)); rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) }
}
for (let pass = 0; pass < passes; pass++) for (const name of pass % 2 ? [...names].reverse() : names) {
  try {
    const r = await once(`${origin}/out/${suite}-${name}/?suite=${suite}&name=${name}&rounds=${rounds}${process.env.EXTRA ?? ''}`)
    appendFileSync(file, JSON.stringify({ pass, ...r }) + '\n')
    if (r.error) console.log(name, 'ERROR', r.error)
  } catch (e) { console.log(name, 'FAILED', e.message) }
}
server.close()
process.exit(0)
