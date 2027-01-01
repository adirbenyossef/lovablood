// node studio.mjs REPO ROUNDS BROWSER: one real session of the studio, with a scripted model: make an app, type a request in its box, open and close a panel,
// and change the app until the preview shows it. REPO is a built copy of Lovablood.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [repo, rounds = 60, browser = 'chromium'] = process.argv.slice(2), { fakeModel } = await import(join(repo, 'tests/fake_model.mjs')), { freePort } = await import(join(repo, 'tests/suite.mjs'))
const home = mkdtempSync(join(tmpdir(), 'vein2-studio-')), read = f => readFileSync(join(repo, 'demo', f), 'utf8')
const put = (f, content) => ({ tool: 'write_file', input: { path: 'app/' + f, content } })
const changes = 3, model = await fakeModel([put('app_tests.blood', read('app_tests.blood')), put('style.css', read('style.css')), put('app.blood', read('app.blood')), { text: 'Ready.' },
  ...Array.from({ length: changes }, (_, i) => [put('style.css', read('style.css') + `\nbody { outline: ${i + 1}px solid transparent }\n`), { text: `Changed ${i}.` }]).flat()])
const port = await freePort(), at = `http://localhost:${port}`
const server = spawn(join(repo, 'dist/lovablood'), [String(port)], { env: { ...process.env, LOVABLOOD_HOME: join(home, 'projects'), XDG_CONFIG_HOME: home, ANTHROPIC_API_KEY: '', LOVABLOOD_LOCAL_URL: model.url }, stdio: 'ignore' })
const post = (path, body) => fetch(at + path, { method: 'POST', headers: { 'x-lovablood': '1' }, body: JSON.stringify(body) })
const at50 = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] }, show = a => [.5, .95, .99].map(p => at50(a, p).toFixed(2)).join(' / ')
try {
  for (let i = 0; i < 80; i++) { try { await fetch(at); break } catch { await new Promise(r => setTimeout(r, 100)) } }
  const id = await (await post('/api/projects', { mode: 'build', text: 'A demo', provider: 'local', model: 'scripted' })).text()
  const b = await createRequire('/opt/node22/lib/node_modules/')('playwright')[browser].launch(), page = await b.newPage({ viewport: { width: 1440, height: 850 } }); page.setDefaultTimeout(60000)
  await page.goto(at); await page.locator('button', { hasText: /.+/ }).first().waitFor()
  await page.goto(at + '/p/' + id).catch(() => {}); if (!await page.locator('iframe[data-key=preview]').count()) { await page.goto(at); await page.locator('[data-key^="p"] button, button[data-key]').filter({ hasText: /demo|lunch|who|coffee|pick/i }).first().click() }
  await page.locator('.event.version').first().waitFor(); await page.frameLocator('iframe[data-key=preview]').locator('button').first().waitFor()
  const measured = await page.evaluate(async rounds => {
    const post = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }), painted = async () => { await new Promise(requestAnimationFrame); await post() }
    const box = [...document.querySelectorAll('textarea')].at(-1), out = { elements: document.querySelectorAll('#app *').length, type: [], typePaint: [], panel: [], panelPaint: [] }
    const time = async (act, a, b) => { await painted(); const t = performance.now(); act(); for (let k = 0; k < 20; k++) await null; a?.push(performance.now() - t); await painted(); b?.push(performance.now() - t) }
    let text = ''; const words = 'Please make the button a little larger and show the winner in red. '
    box.focus(); for (let i = -10; i < rounds; i++) { text += words[(i + 10) % words.length]; await time(() => { box.value = text; box.dispatchEvent(new InputEvent('input', { bubbles: true })) }, i < 0 ? null : out.type, i < 0 ? null : out.typePaint) }
    out.kept = box.value === text && document.activeElement === box
    const more = document.querySelector('button[aria-label="More"], button[data-key=more]') ?? [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'More')
    if (more) for (let i = 0; i < Math.min(rounds, 30); i++) { await time(() => (more.isConnected ? more : document.querySelector('button[aria-label="More"], button[data-key=more]')).click(), out.panel, out.panelPaint); if (i % 2 === 0) out.opened = document.querySelectorAll('#app *').length - out.elements }
    return out
  }, +rounds)
  const waits = []
  for (let i = 0; i < changes; i++) { const t = Date.now(); await post(`/api/p/${id}/ask`, { mode: 'build', text: 'Change ' + i, provider: 'local', model: 'scripted' }); await page.waitForFunction(n => document.querySelectorAll('.event.version').length >= n, i + 2); waits.push(Date.now() - t) }
  console.log(`${repo} ${browser}: ${measured.elements} elements, focus and text kept: ${measured.kept}, panel adds ${measured.opened}\n  typing, script ms p50/p95/p99: ${show(measured.type)}, to paint ${show(measured.typePaint)}\n  panel, script: ${measured.panel.length ? show(measured.panel) + ', to paint ' + show(measured.panelPaint) : 'not found'}\n  request to a new version: ${waits.join(', ')} ms`)
  await b.close()
} finally { server.kill(); model.close?.(); rmSync(home, { recursive: true, force: true }) }
process.exit(0)
