// Choosing who writes the code: from the + of the box and from the panel beside the sidebar. Only providers that work
// now are shown, with the models they list themselves. The providers and `claude` are stand-ins.
//   node tests/models.mjs [FOLDER FOR SCREENSHOTS]
// In the Lab: after a change to cli/models, cli/provider, cli/claude_code, studio/models, studio/screens, studio/studio
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeModel } from './fake_model.mjs'
import { cleanUp, freePort, toolchain } from './suite.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'lovablood-models-'))
mkdirSync(join(home, 'bin'))
// Installed, and not signed in.
writeFileSync(join(home, 'bin/claude'), '#!/bin/sh\necho \'{"loggedIn": false}\'\n', { mode: 0o755 })
const model = await fakeModel([{ text: 'Here is the plan.' }])
const asked = []
const lists = {
  a: { data: [{ id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6' }, { id: 'claude-sonnet-5-6', display_name: 'Claude Sonnet 5.6' }, { id: 'claude-haiku-4-5', display_name: 'Claude Haiku 4.5' }] },
  g: { data: [{ id: 'models/gemini-made-up' }, { id: 'models/gemini-embedding' }] },
}
const providers = createServer(async (req, res) => {
  asked.push({ url: req.url, key: req.headers['x-api-key'] ?? req.headers.authorization })
  const list = lists[req.url[1]]
  if (req.method === 'GET') { res.writeHead(list ? 200 : 404).end(JSON.stringify(list ?? {})); return }
  let body = ''
  for await (const c of req) body += c
  const answer = await fetch(model.url + req.url.slice(2), { method: 'POST', body })
  res.writeHead(answer.status).end(await answer.text())
})
await new Promise(r => providers.listen(0, '127.0.0.1', r))
const url = name => `http://127.0.0.1:${providers.address().port}/${name}`
const port = await freePort()
const at = `http://localhost:${port}`
const env = { ...process.env, PATH: `${home}/bin:${process.env.PATH}`, HOME: home, LOVABLOOD_HOME: join(home, 'projects'), XDG_CONFIG_HOME: join(home, 'config'), LOVABLOOD_TOOLCHAIN: toolchain, ANTHROPIC_API_KEY: 'made-up', LOVABLOOD_ANTHROPIC_URL: url('a'), LOVABLOOD_GEMINI_URL: url('g'), LOVABLOOD_LOCAL_URL: url('none') }
for (const name of ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY']) delete env[name]
const server = spawn(join(root, 'dist/lovablood'), [String(port)], { env, stdio: ['ignore', 'ignore', 'inherit'] })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
const shot = async name => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, name + '.png') }) } }
const button = name => page.getByRole('button', { name, exact: true })
const press = name => button(name).click()
const choose = () => page.locator('[data-key=model]').click()
const named = () => page.locator('[data-key=model]').innerText().then(t => t.replace(/\s+/g, ' ').trim())
const search = page.getByLabel('Search models and providers')
const rail = () => page.locator('.makers button').evaluateAll(all => all.map(b => b.getAttribute('aria-label')))
const choice = () => page.evaluate(() => JSON.stringify({ ...localStorage }))
const fits = () => page.locator('.picker').evaluate(p => { const r = p.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })
try {
  for (let i = 0; i < 50; i++) { try { await fetch(at + '/api/home'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
  assert.equal((await fetch(at + '/api/models', { method: 'POST', body: 'anthropic' })).status, 403, 'another site could ask')
  await page.goto(at)
  await choose()
  await button('Sonnet 5.6').waitFor()
  assert.deepEqual(await rail(), ['Anthropic'], 'a provider that does not work is shown')
  assert.equal(await page.getByRole('dialog').count(), 0)
  assert.ok(await fits())
  await shot('1-box')
  await press('Sonnet 5.6')
  assert.equal(await page.locator('.picker').count(), 0, 'it stays open after the choice')
  assert.match(await choice(), /anthropic claude-sonnet-5-6/)
  assert.match(await named(), /Sonnet 5\.6 Med$/)
  const at_x = key => page.locator(`[data-key=${key}]`).first().boundingBox().then(b => b.x)
  const order = await Promise.all(['attach', 'model', 'mode', 'voice', 'send'].map(at_x))
  assert.deepEqual(order, [...order].sort((a, b) => a - b)); assert.ok(order[2] - order[1] > 200, '"Build" is not on the right')
  console.log('ok  the name of the model in the box opens the models of what is connected, and nothing else')

  await choose()
  await press('High')
  assert.equal(await button('High').getAttribute('aria-pressed'), 'true')
  await press('Haiku 4.5'); await choose()
  assert.equal(await page.locator('.effort').count(), 0, 'this model has no effort to set')
  await search.fill('brand-new-model'); await search.press('Enter')
  assert.match(await choice(), /anthropic brand-new-model/)
  await choose(); await search.fill('sonnet'); await search.press('Enter')
  await page.reload()
  await choose()
  assert.equal(await button('High').getAttribute('aria-pressed'), 'true', 'the effort was forgotten')
  assert.equal(await button('Sonnet 5.6').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'model')
  console.log('ok  effort only where it counts, searching, a name that no list has, and both stay after a reload')

  await page.locator('[data-key=draft]').fill('A clock that')
  await press('Models')
  await page.getByRole('heading', { name: 'Models', level: 1 }).waitFor()
  assert.equal(await button('Models').getAttribute('aria-pressed'), 'true'); assert.equal(await page.locator('[role=dialog]').count(), 0)
  await press('Connect another')
  await button('Claude Code').click()
  await button('Sign in').waitFor()
  const [name, sign] = [await button('Claude Code').boundingBox(), await button('Sign in').boundingBox()]
  assert.ok(sign.x >= name.x + name.width && Math.abs(sign.y + sign.height / 2 - name.y - name.height / 2) < 2, '"Sign in" is not beside the name of its provider')
  await press('Local model')
  await page.getByText('Nothing answers yet.').waitFor()
  await press('Google Gemini')
  await shot('2-connect')
  await page.getByLabel('Paste your Google Gemini key').fill('made-up-too')
  await press('Save')
  await button('gemini-made-up').waitFor()
  assert.equal(await button('gemini-embedding').count(), 0)
  assert.ok(asked.some(x => x.url === '/g/models' && x.key === 'Bearer made-up-too'))
  assert.deepEqual(await rail(), ['Anthropic', 'Google Gemini', 'Connect another'])
  assert.match(await choice(), /claude-sonnet-5-6/, 'a new key took the chosen model away')
  assert.ok(await page.locator('.models-in').evaluate(n => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && n.scrollWidth <= n.clientWidth }), 'the page is wider than the window')
  await shot('3-page')
  await press('New')
  assert.equal(await page.locator('[data-key=draft]').inputValue(), 'A clock that', 'the request that was begun is gone')
  console.log('ok  the page Models connects another provider, and keeps the request that was begun')

  await press('Build'); await page.locator('[data-key=mode-plan]').click()
  await page.locator('[data-key=draft]').fill('A clock')
  await press('Build it')
  await page.getByText('Here is the plan.').waitFor()
  const sent = model.seen[0].body
  assert.equal(sent.model, 'claude-sonnet-5-6')
  assert.deepEqual(sent.output_config, { effort: 'high' })
  assert.deepEqual(errors, [])
  console.log('ok  the request goes out with the model and the effort')
} finally { providers.closeAllConnections(); providers.close(); await cleanUp(home, [server], browser, model) }
