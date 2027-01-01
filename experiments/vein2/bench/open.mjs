// Opens an address in a real Firefox or WebKitGTK, which nothing drives: what a page finds out, it posts to /result itself.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
export function open(browser, url) {
  const dir = mkdtempSync('/tmp/prof-')
  let p
  if (browser === 'firefox') {
    writeFileSync(join(dir, 'user.js'), ['browser.shell.checkDefaultBrowser', 'datareporting.policy.dataSubmissionEnabled', 'app.update.enabled', 'browser.aboutwelcome.enabled'].map(k => `user_pref("${k}", false);`).join('\n'))
    p = spawn('/tmp/browsers/ff/firefox/firefox', ['--headless', '--no-remote', '--profile', dir, '--width', '1280', '--height', '800', url], { stdio: 'ignore', env: { ...process.env, HOME: dir }, detached: true })
  } else p = spawn('xvfb-run', ['-a', '-s', '-screen 0 1280x900x24', '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', '--geometry=1280x800', url], { stdio: 'ignore', env: { ...process.env, HOME: dir, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', LIBGL_ALWAYS_SOFTWARE: '1', NO_PROXY: '127.0.0.1', http_proxy: '', https_proxy: '' }, detached: true })
  return async () => { try { process.kill(-p.pid, 'SIGTERM') } catch {} await new Promise(r => setTimeout(r, 400)); rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) }
}
// Runs `fn(arg)` inside the page at `path` and returns its answer, in any of the three browsers.
export async function inside(browser, path, fn, arg, { routes = {}, limit = 100000, errors = [] } = {}) {
  let got; const answer = new Promise((done, bad) => { got = done; setTimeout(() => bad(new Error('no answer in time')), limit) })
  const check = (q, s, u, send) => send(200, 'text/javascript', `const errors = []; addEventListener('error', e => errors.push(e.message)); const warn = console.warn; console.warn = m => { errors.push(String(m)); warn(m) }; let r; try { r = await (${fn})(${JSON.stringify(arg)}) } catch (e) { r = { problem: String(e) } } await fetch('/result', { method: 'POST', body: JSON.stringify({ r, errors }) })`)
  const { origin } = await serve({ routes: { ...routes, '/check.mjs': check }, onResult: r => got(r) }), url = origin + path
  let close
  if (browser === 'chromium') { const b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch(), p = await b.newPage(); await p.goto(url); close = () => b.close() }
  else close = open(browser, url)
  try { const { r, errors: e } = await answer; errors.push(...e); return r } finally { await close() }
}
