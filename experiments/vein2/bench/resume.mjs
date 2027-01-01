// node resume.mjs: what happens between the server's page and the first event, in Chromium. Each line is a claim of the design, tried.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { servePack } from './serve_pack.mjs'
let missing = false
const { origin, asked } = await servePack({ gone: p => missing && /\/host\.\w+\.js$/.test(p) })
const b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch()
const open = async (path, { kept, wait = 150 } = {}) => {
  asked.length = 0
  const c = await b.newContext(), p = await c.newPage(); p.errors = []
  p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => ['error', 'warning'].includes(m.type()) && p.errors.push(m.text()))
  await p.addInitScript(kept => {
    for (const k in kept ?? {}) localStorage.setItem('vein:' + k, kept[k])
    document.addEventListener('DOMContentLoaded', () => { const r = document.getElementById('app'); if (!r) return; window.was = [...r.querySelectorAll('*')]; window.changes = []; new MutationObserver(l => window.changes.push(...l.map(m => m.type + ':' + (m.target.dataset?.key ?? m.target.parentElement?.dataset.key)))).observe(r, { subtree: true, childList: true, attributes: true, characterData: true }) })
  }, kept)
  await p.goto(origin + path); await p.waitForTimeout(wait); return p
}
const files = () => asked.map(a => a.split('/').pop().replace(/\.\w{10}\./, '.')).filter(Boolean).join(' ')
const state = p => p.evaluate(() => ({ same: window.was.every(e => e.isConnected), changes: window.changes, redrawn: +(document.getElementById('app').dataset.redrawn ?? 0) }))
const settled = p => p.waitForFunction(() => window.vein === null)
const done = text => console.log('ok  ' + text)

let p = await open('/pack-static/')
assert.equal(files(), 'style.css'); assert.equal(await p.locator('script').count(), 0); done('a page that only says something asks for its style and nothing else')

p = await open('/pack-tip/')
assert.equal(files(), 'style.css boot.js'); done('Tip Splitter shows with boot.js alone: no WebAssembly and no host.js')
await p.locator('[data-key=more]').click(); await p.locator('[data-key=count]', { hasText: '3 people' }).waitFor()
let s = await state(p); assert.ok(s.same); assert.equal(s.redrawn, 0); assert.deepEqual(s.changes, ['characterData:count']); done('its first press changes one text, and every element of the server stays: ' + s.changes)

p = await open('/pack-tip/')
await p.locator('[data-key=bill]').click(); await p.keyboard.type('84.50'); await p.locator('[data-key=each]').waitFor(); await p.keyboard.press('ArrowLeft'); await p.keyboard.type('9')
s = await p.evaluate(() => { const e = document.activeElement; return [e.dataset.key, e.value, e.selectionStart] }); assert.deepEqual(s, ['bill', '84.590', 5]); done('typing that begins before the app is there keeps its text, focus and caret')

p = await open('/pack-tip/', { kept: { tip: '25' } }); await settled(p); await p.waitForTimeout(50)
assert.match(files(), /app\.wasm/); assert.equal(await p.locator('[data-key=tip-25]').getAttribute('aria-pressed'), 'true'); s = await state(p); assert.ok(s.same); done('someone who was here before gets their setting without a press: ' + s.changes.length + ' changes')

p = await open('/pack-sun/?data'); assert.ok(await p.locator('[data-key=temp-chart] svg').count())
assert.equal(files(), 'style.css boot.js'); done('the Sun app shows its charts from the server with boot.js alone')
await p.evaluate(() => { document.querySelectorAll('[data-key=places] [data-key=open]')[1].click() }); await settled(p); await p.waitForTimeout(200)
s = await state(p); assert.equal(s.redrawn, 0); assert.ok(!asked.includes('meteo'), 'asked for the weather again'); assert.ok(await p.locator('[data-key=temp-chart] svg').count())
done(`its first press goes on from the server's answers: weather asked 0 times, ${s.changes.length} changes`)
p = await open('/pack-sun/?data&fail'); const text = (await p.locator('#app').innerText()).match(/[^\n]*(try again|busy|couldn|didn)[^\n]*/i)?.[0]; assert.ok(text); await p.click('[data-key=find]'); await p.locator('[data-key=temp-chart] svg').first().waitFor(); done(`an error drawn by the server ("${text.slice(0, 60)}") can be tried again, and then the charts come`)
p = await open('/pack-sun/?data&zone=Asia/Tokyo'); await p.mouse.move(200, 200); await p.mouse.move(210, 200); await settled(p); await p.waitForTimeout(400)
s = await state(p); assert.equal(s.redrawn, 1); assert.ok(asked.includes('meteo')); assert.ok(await p.locator('[data-key=temp-chart] svg').count()); done('a wrong guess of the time zone: the app starts over and asks for the weather itself and shows it')
p = await open('/pack-sun/?data', { kept: { wishes: '{"want":15,"sun":"some","rain":"none","fahrenheit":false,"area":"all"}' } }); await settled(p); await p.waitForTimeout(300)
assert.match(await p.locator('[data-key=want]').innerText(), /15/); done('kept wishes that the server could not know win over its page')

missing = true
p = await open('/pack-tip/'); await p.locator('[data-key=bill]').click().catch(() => {}); missing = false
p = await open('/pack-tip/', { wait: 50 }); await p.evaluate(() => {}); missing = true
await p.evaluate(() => { const e = document.querySelector('[data-key=bill]'); e.value = '60'; e.dispatchEvent(new InputEvent('input', { bubbles: true })) }); setTimeout(() => { missing = false }, 5)
await p.locator('[data-key=each]').waitFor(); assert.equal(await p.inputValue('[data-key=bill]'), '60'); done('a page whose files are gone loads the new version once and keeps what was typed')
p = await open('/pack-sun/?data'); const html = await (await fetch(origin + '/pack-sun/?data')).text(); assert.ok(!/<script(?![^>]*(src=|application\/json))/.test(html)); assert.deepEqual(p.errors, []); done('no inline code: all of it runs under a policy without unsafe-inline for scripts')
await b.close(); process.exit(0)
