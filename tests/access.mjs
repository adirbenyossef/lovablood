// The studio with the keyboard alone and as a screen reader is told about it: names, focus, windows,
// announcements and contrast, in light and dark. No real screen reader takes part: scripts/orca.mjs has one.
// The model is scripted.
//   node tests/access.mjs [FOLDER FOR SCREENSHOTS]
// In the Lab: after a change to studio/screens, studio/aloud, studio/lab, studio/web/style.css, vein/view, vein/host.js
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeModel } from './fake_model.mjs'
import { cleanUp, freePort } from './suite.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'lovablood-access-'))
const demo = f => ({ tool: 'write_file', input: { path: 'app/' + f, content: readFileSync(join(root, 'demo', f), 'utf8') } })
const question = { question: 'Who adds the options?', pick: 'One person', options: [{ label: 'One person', about: 'Whoever is holding the phone.' }, { label: 'Everyone', about: 'Each friend adds their own.' }] }
const model = await fakeModel([
  { wait: 1200, tool: 'ask_person', input: question },
  { wait: 1200, ...demo('app_tests.blood') }, demo('style.css'), demo('app.blood'),
  { text: 'Your app is ready.' },
  { wait: 800, status: 400, message: 'this key was refused' },
])
const port = await freePort()
const at = `http://localhost:${port}`
const server = spawn(join(root, 'dist/lovablood'), [String(port)], { env: { ...process.env, LOVABLOOD_HOME: join(home, 'projects'), XDG_CONFIG_HOME: home, ANTHROPIC_API_KEY: '', LOVABLOOD_LOCAL_URL: model.url }, stdio: ['ignore', 'ignore', 'inherit'] })
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1360, height: 850 }, reducedMotion: 'reduce' })
const page = await context.newPage()
page.setDefaultTimeout(20000)
// Reads screenshots, so that what counts is what the browser really painted.
const eye = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e)))
const shot = async name => shots && page.screenshot({ path: join(shots, name + '.png') })
const post = (path, body) => fetch(at + path, { method: 'POST', headers: { 'x-lovablood': '1' }, body: JSON.stringify(body) })
const key = k => page.keyboard.press(k)
const wrong = new Set()

// WCAG 2.2: relative luminance and contrast.
await eye.evaluate(() => {
  const part = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  const light = c => 0.2126 * part(c[0]) + 0.7152 * part(c[1]) + 0.0722 * part(c[2])
  self.contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  self.pixels = async png => {
    const picture = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob())
    const c = new OffscreenCanvas(picture.width, picture.height).getContext('2d')
    c.drawImage(picture, 0, 0)
    return c.getImageData(0, 0, picture.width, picture.height)
  }
})
const painted = async () => (await page.screenshot()).toString('base64')

/// Compares every text, icon and field on the screen with what is painted behind and around it.
async function contrast(where) {
  const now = () => page.evaluate(() => document.getElementById('app').innerHTML)
  const before = await now()
  const found = await page.evaluate(() => {
    const out = [], colors = s => [...s.matchAll(/rgba?\(([^)]*)\)/g)].map(m => m[1].split(/[ ,/]+/).map(Number))
    // The part of a box that a scrolling list around it shows. What is behind the rest belongs to something else.
    const seen = (n, r) => {
      let [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom]
      for (let p = n.parentElement; p; p = p.parentElement) {
        if (getComputedStyle(p).overflowY === 'visible') continue
        const b = p.getBoundingClientRect()
        left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom)
      }
      return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
    }
    const add = (n, what, r, color, need, icon) => {
      r = seen(n, r)
      if (r.width < 2 || r.height < 2 || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) return
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!top || !(n.contains(top) || top.contains(n) || n.closest('.card')?.contains(top) || top.matches('.source, .attach input'))) return
      if (!n.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return
      let see = 1
      for (let p = n; p; p = p.parentElement) see *= Number(getComputedStyle(p).opacity)
      if (see < 0.05) return
      for (const c of color) out.push({ what, need, icon, color: c.slice(0, 3), see: see * (c[3] ?? 1), box: [r.left, r.top, r.right, r.bottom].map(Math.round) })
    }
    const ink = (n, s = getComputedStyle(n)) => s.backgroundClip === 'text' ? colors(s.backgroundImage) : colors(s.webkitTextFillColor)
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const n = walk.currentNode.parentElement, text = walk.currentNode.data.trim()
      if (!text || n.closest('script, style, option, textarea')) continue
      const s = getComputedStyle(n), size = parseFloat(s.fontSize), range = document.createRange()
      range.selectNodeContents(walk.currentNode)
      const rects = [...range.getClientRects()]
      for (const r of rects.slice(0, 40)) add(n, `"${text.slice(0, 50)}"`, r, n.namespaceURI.endsWith('svg') ? colors(s.fill) : ink(n), size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5)
    }
    for (const n of document.querySelectorAll('input, textarea, select')) {
      if (['file', 'color'].includes(n.type) || n.matches('.source')) continue
      const name = n.ariaLabel, r = n.getBoundingClientRect(), empty = !n.value
      add(n, `${empty ? 'the hint' : 'the text'} in "${name}"`, new DOMRect(r.left + 8, r.top + 6, r.width - 16, r.height - 12), ink(n, getComputedStyle(n, empty ? '::placeholder' : undefined)), 4.5)
      // The arrow of the page menu shows what it is.
      if (n.matches('.page-menu')) continue
      const box = n.closest('.composer, .seg') ?? n, b = box.getBoundingClientRect(), line = getComputedStyle(box)
      out.push({ what: `the edge of "${name}"`, need: 3, line: parseFloat(line.borderLeftWidth) ? colors(line.borderLeftColor)[0] : colors(line.backgroundColor)[0], edge: [Math.round(b.left), Math.round(b.top + b.height / 2)], shown: !!n.closest('body') && b.left > 4 && b.top > 0 && b.bottom < innerHeight && box.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)) })
    }
    for (const n of document.querySelectorAll('button.i, a .i, button .i, label.i, li .i')) {
      const s = getComputedStyle(n, '::before'), r = n.getBoundingClientRect()
      if (s.content !== 'none' && r.width) add(n, `the icon in "${n.closest('button, a, label, li').ariaLabel ?? n.closest('button, a, label, li').textContent}"`, r, colors(s.backgroundColor), 3, true)
    }
    return out
  })
  const hide = await page.addStyleTag({ content: '*, *::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; } *::before, *::after { opacity: 0 !important; } svg text { opacity: 0 !important; } .working, .going { background: none !important; }' })
  const png = await painted()
  await hide.evaluate(n => n.remove())
  // Something arrived meanwhile, so the picture and the list may differ.
  if (await now() !== before) return contrast(where)
  const bad = await eye.evaluate(async ([png, found]) => {
    const p = await pixels(png), at = (x, y) => p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 3), out = []
    for (const f of found) {
      if (f.edge) {
        if (!f.shown) continue
        const best = f.line[3] === 0 ? 1 : contrast(at(f.edge[0] - 3, f.edge[1]), f.line)
        if (best < f.need) out.push(`${f.what} has ${best.toFixed(2)}`)
        continue
      }
      const all = []
      for (let y = f.box[1]; y < f.box[3]; y += 2) for (let x = f.box[0]; x < f.box[2]; x += 2) { const b = at(x, y); all.push(contrast(b, f.color.map((c, i) => c * f.see + b[i] * (1 - f.see)))) }
      all.sort((a, b) => a - b)
      // A line that crosses the box of a text isn't behind it. An icon is in the middle of a bigger box.
      const least = all[Math.floor(all.length * (f.icon ? 0.5 : 0.05))]
      if (least < f.need) out.push(`${f.what} has ${least.toFixed(2)}, not ${f.need}`)
    }
    return out
  }, [png, found])
  assert.ok(found.length > 3, 'nothing was compared on ' + where)
  for (const b of bad) wrong.add(`contrast, ${where}: ${b}`)
}
/// What every screen has to pass, in light and dark.
async function screen(name) {
  const tree = await page.locator('body').ariaSnapshot()
  // A screen reader stops at an empty one while someone reads down the page, and says only "status bar".
  if (/^\s*- status$/m.test(tree)) wrong.add(`names, ${name}: an empty status`)
  assert.ok(await page.getByRole('banner').count() < 2, `${name} has two banners`)
  for (const line of tree.split('\n')) if (/^\s*- (button|link|textbox|searchbox|combobox|spinbutton|checkbox|dialog|heading|navigation|complementary|region|img)\b(?! ")/.test(line) && !/^\s*- (img|heading.*|link|button)\s*:? \S/.test(line)) wrong.add(`names, ${name}: ${line.trim()}`)
  for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); await contrast(`${name}, ${scheme}`); await shot(`${name}-${scheme}`) }
  await page.emulateMedia({ colorScheme: 'light' })
}

const focused = () => page.evaluate(() => { const n = document.activeElement; return !n || n === document.body ? '' : n.ariaLabel || n.title || n.textContent }).then(s => s.trim())
const inside = () => page.evaluate(() => !!document.activeElement.closest('[data-close]'))
const looked = new Set()
/// Whether someone can see where the focus is: with it, the picture has to differ clearly from the one without.
async function visible() {
  const n = await page.evaluate(() => {
    const n = document.activeElement
    if (!n || n === document.body) return null
    const r = n.getBoundingClientRect(), keys = []
    for (let p = n; p; p = p.parentElement) keys.push(p.dataset?.key ?? '')
    return { id: keys.join('<'), frame: n.localName === 'iframe', name: n.ariaLabel || n.textContent.slice(0, 40), size: r.width + r.height }
  })
  // After the last control Tab leaves the page.
  if (!n || n.frame || looked.has(n.id)) return
  looked.add(n.id)
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    const on = await painted()
    await page.evaluate(() => { self.had = document.activeElement; had.blur() })
    const off = await painted()
    // A redraw meanwhile takes the tabindex from a part of the page that has it only for the focus.
    await page.evaluate(() => { if (had.tabIndex < 0) had.tabIndex = -1; had.focus() })
    const changed = await eye.evaluate(async ([a, b]) => {
      const x = await pixels(a), y = await pixels(b)
      let n = 0
      for (let i = 0; i < x.data.length; i += 4) if ((x.data[i] !== y.data[i] || x.data[i + 1] !== y.data[i + 1]) && contrast(x.data.subarray(i, i + 3), y.data.subarray(i, i + 3)) >= 3) n++
      return n
    }, [on, off])
    // A ring of one pixel around it would be twice its width and height. The windows are big, and a part of them is enough.
    if (changed < Math.min(n.size * 2, 900)) wrong.add(`focus, ${scheme}: "${n.name}" changes ${changed} pixels, for a size of ${Math.round(n.size)}`)
  }
  await page.emulateMedia({ colorScheme: 'light' })
}
/// Goes on with Tab until it is on `name`, and looks at every stop.
async function onto(name, look = true) {
  const passed = []
  for (let i = 0; i < 90; i++) {
    const now = await focused()
    if (typeof name === 'string' ? now === name : name.test(now)) return
    passed.push(now)
    await key('Tab')
    if (look) await visible()
  }
  throw new Error(`Tab never reached ${name}: ${passed.join(' | ')}`)
}
const press = async (name, look) => { await onto(name, look); await key('Enter') }
/// Every stop of Tab on this screen, once around.
async function around() {
  await page.evaluate(() => document.activeElement.blur())
  const names = []
  for (let i = 0; i < 90; i++) {
    await key('Tab')
    const now = await page.evaluate(() => { const n = document.activeElement; if (n === document.body) return 'out'; if (n.localName === 'iframe') return 'frame'; if (n === self.first) return 'again'; self.first ??= n; return 'on' })
    if (now === 'out' || now === 'again') break
    names.push(now === 'frame' ? now : await focused())
    await visible()
  }
  await page.evaluate(() => { delete self.first })
  return names
}
/// Opens a window or a menu, which has to take the focus, keep it, close with Escape and give it back.
async function over(opener, item) {
  await press(opener)
  const from = await page.evaluateHandle(() => document.activeElement)
  if (item) { assert.ok(await inside(), `the menu "${opener}" does not take the focus`); await press(item) }
  await page.getByRole('dialog').waitFor()
  assert.ok(await inside(), `the window of "${item ?? opener}" does not take the focus`)
  await visible()
  await page.waitForLoadState('networkidle')
  const stops = await page.getByRole('dialog').locator('button, input, select, a[href], summary').count()
  for (const k of ['Tab', 'Shift+Tab']) for (let i = 0; i < stops + 3; i++) { await key(k); assert.ok(await inside(), `${k} leaves the window of "${item ?? opener}"`); await visible() }
  await screen('window ' + (item ?? opener))
  await key('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  // The button that opened a menu is the one that had the focus before.
  const back = item ? await focused() === opener : await from.evaluate(n => n === document.activeElement || !n.isConnected) && await focused() === opener
  assert.ok(back, `the window of "${item ?? opener}" left the focus on "${await focused()}"`)
}
const said = () => page.evaluate(() => self.said.splice(0))
const hears = text => page.waitForFunction(t => self.said.some(s => s.startsWith(t)), text, { timeout: 120000 })
const app = page.frameLocator('.screen iframe')
const later = ms => new Promise(r => setTimeout(r, ms))
async function finished(id) { for (;;) { const p = await (await fetch(`${at}/api/p/${id}`)).json(); if (!p.running) return p; await later(150) } }

try {
  for (let i = 0; i < 50; i++) { try { await fetch(at + '/api/home'); break } catch { await later(100) } }
  // What a screen reader hears by itself: each new text of the region that is always there.
  await page.addInitScript(() => {
    self.said = []
    let last = ''
    new MutationObserver(() => { const now = document.querySelector('[data-key=aloud]')?.textContent ?? ''; if (now !== last && now) self.said.push(now); last = now }).observe(document, { subtree: true, childList: true, characterData: true })
  })
  await page.goto(at)
  await page.getByRole('button', { name: 'An example' }).waitFor()
  await screen('home')
  await around()
  assert.equal(await page.getByRole('button', { name: 'Models', exact: true }).getAttribute('aria-pressed'), 'false', 'nobody hears that Models is another place')
  await press('Models'); await press('Local model'); await onto('Search models and providers'); await page.keyboard.type('scripted'); await key('Enter')
  assert.equal(await page.getByRole('button', { name: 'Models', exact: true }).getAttribute('aria-pressed'), 'true')
  await press('New')
  console.log('ok  the first screen and the page for the model, with the keyboard alone')

  await onto('Ask Lovablood to create an app that...', false)
  await page.keyboard.type('Settle arguments with friends')
  await key('Enter')
  await hears('Lovablood has a question')
  assert.ok(await page.locator('.side textarea').evaluate(n => n === document.activeElement), 'the focus did not move to the new box')
  await screen('question')
  assert.equal(await focused(), 'Your request', 'a name that changes with the hint is read again when work starts and ends')
  await page.getByRole('button', { name: "One person Lovablood's pick Whoever is holding the phone.", exact: true }).waitFor()
  await press(/^Everyone/, false)
  assert.equal(await page.getByRole('button', { name: /^Everyone/ }).getAttribute('aria-pressed'), 'true')
  await press('Submit', false)
  await hears('Finished.')
  await later(3000)
  assert.deepEqual(await said(), ['Lovablood is working on it.', 'Lovablood has a question for you, above the box for requests.', 'Finished. The app has a new version.'])
  assert.ok(await focused(), 'the focus went away while the app was built')
  console.log('ok  from an idea to the finished app, and its start, question and end were each said once')

  assert.equal(await focused(), 'Your request')
  await page.getByRole('button', { name: 'Version: Settle arguments with friends' }).waitFor()

  // The browser doesn't let a frame take the focus by itself before someone was in it, also not with Tab on
  // the way. Looking into it counts too, so nothing here may do so before the arrow key.
  const point = async () => { await press('More options'); await press('Point at something in the app'); await page.getByText('Selecting in the app').waitFor() }
  // One application in another, or Orca may go on reading: see veintap/preview.js.
  const picking = app.getByRole('application', { name: 'Selecting in the app', exact: true }).getByRole('application', { name: /Escape stops/ })
  const spoken = async () => (await app.locator('[role=status]').allTextContents()).join(' ')
  await page.evaluate(() => { self.went = []; addEventListener('focusin', e => self.went.push(e.target.textContent.trim())) })
  await point()
  await page.waitForFunction(() => document.activeElement.localName === 'iframe')
  // Here the frame may pull the focus over by itself. With a real screen reader it stayed where the studio had put it.
  assert.ok(!(await page.evaluate(() => self.went)).includes('Preview'), 'the focus went to the tab Preview, not into the app')
  await later(500)
  await key('ArrowDown')
  await picking.waitFor()
  assert.equal(await picking.evaluate(n => n.contains(document.activeElement)), true, 'a screen reader keeps the arrow keys')
  assert.match(await spoken(), /\w/, 'nobody hears where the arrow keys are')
  await key('Escape')
  await page.getByText('Selecting in the app').waitFor({ state: 'detached' })
  // Afterwards it is a page again, which a screen reader can read.
  await app.locator('[role=application]').first().waitFor({ state: 'detached' })
  assert.equal(await focused(), 'More options')
  await press('More options'); await press('Comment on things in the app')
  await page.getByText('Selecting in the app').waitFor()
  await picking.waitFor()
  await key('Escape')
  await page.getByText('Selecting in the app').waitFor({ state: 'detached' })
  assert.equal(await focused(), 'More options')
  await said()
  await screen('workspace')
  await around()
  await point()
  await picking.waitFor()
  await screen('selecting')
  await later(300)
  for (let i = 0; i < 30 && !(await spoken()).includes('h1'); i++) { await key('ArrowDown'); await later(100) }
  assert.match(await spoken(), /h1/, 'the arrow keys never came to the title')
  await key('Control+c')
  await page.waitForFunction(() => document.activeElement?.dataset.key === 'draft')
  await hears('Selected: title.')
  await visible()
  await screen('selected')
  await press('Where it is')
  await screen('selected place')
  await press('Edit')
  await screen('selected edit')
  await onto('New text')
  await key('ControlOrMeta+a'); await page.keyboard.type('Still undecided?')
  await press('Change text')
  await app.getByText('Still undecided?').waitFor()
  await hears('Finished.')
  assert.ok(await focused(), 'the focus went away with the fields of the element')
  await around()
  console.log('ok  an element was found by ear, changed, and let go again')

  await said()
  await press('History')
  assert.equal(await page.getByRole('button', { name: 'History' }).getAttribute('aria-pressed'), 'true')
  assert.equal(await page.getByRole('button', { name: 'Restore' }).last().getAttribute('aria-description'), 'A blank page')
  await screen('versions')
  await around()
  await press('Restore')
  await app.getByText("Can't decide?").waitFor({ state: 'attached' })
  await hears('Finished. The app has a new version.')
  assert.ok(await focused(), 'the focus went away with a restored version')
  for (const s of ['Database', 'Users', 'Storage', 'Backups', 'Secrets', 'Analytics', 'SEO', 'Emails', 'Jobs', 'Payments', 'Domains', 'Security', 'Files', 'Publishing', 'AI', 'Usage']) {
    await press(s)
    await page.waitForLoadState('networkidle')
    await screen(s)
    await around()
  }
  await press('Code')
  assert.equal(await focused(), 'Code')
  await press('app.blood')
  await page.waitForFunction(() => document.querySelector('.source')?.value.includes('namespace app'))
  await screen('code')
  await onto('app/app.blood')
  await visible()
  await press('Preview')
  assert.equal(await focused(), 'Preview')
  console.log('ok  a version was restored, and every screen was opened and looked at')

  await over('Share')
  let look
  await page.route('**/api/cloud', async r => { await new Promise(done => { look = done }); await r.continue() })
  await press('Publish')
  const state = page.locator('[data-key=cloud-state]')
  assert.equal(await state.getAttribute('aria-live') + await state.textContent(), 'polite')
  look()
  await page.waitForFunction(() => document.querySelector('[data-key=cloud-state]').textContent)
  await key('Escape')
  await page.unroute('**/api/cloud')
  await over('Publish')
  for (const item of ['Send to GitHub', 'Delete']) await over('Duel', item)
  await press('Duel'); await press('Choose the model')
  assert.ok(await inside(), 'the panel for the model does not take the focus')
  await screen('the panel for the model')
  await key('Escape')
  assert.equal(await focused(), 'Duel')
  for (const [opener, item] of [['Duel', 'Rename'], ['Build', /^Plan/], ['More options', 'Comment on things in the app']]) {
    await press(opener)
    assert.ok(await inside(), `the menu "${opener}" does not take the focus`)
    await onto(item)
    await screen('menu ' + opener)
    await key('Escape')
    assert.equal(await focused(), opener)
  }
  await press('Duel'); await press('Rename')
  assert.equal(await focused(), "The project's name")
  await screen('rename')
  await press('Cancel')
  assert.equal(await focused(), 'Duel')
  console.log('ok  windows and menus take the focus, keep it, close with Escape and give it back')

  await said()
  await page.locator('.side textarea').focus()
  await page.keyboard.type('Make it blue')
  await key('Enter')
  await hears("That didn't work.")
  await later(3000)
  assert.deepEqual(await said(), ['Lovablood is working on it.', "That didn't work. The reason is at the end of the conversation."])
  await screen('failed')
  console.log('ok  a failure is said once')

  // An example that has accounts, a table and emails, for the screens with something in them.
  const id = await (await post('/api/projects', { text: 'Contact', provider: 'demo', pick: 'contact' })).text()
  await finished(id)
  await press('Show or hide the sidebar')
  await press('Lovablood home')
  assert.equal(await focused(), "Let's build something")
  await page.reload()
  await page.getByRole('button', { name: 'My projects' }).waitFor()
  await screen('projects')
  assert.ok(!(await around()).includes('frame'), 'Tab goes into the small apps on the first screen')
  for (const p of ['Connectors', 'Automations']) { await press(p); await page.locator('.page-in h1', { hasText: p }).waitFor(); assert.equal(await focused(), p); await screen(p); await around() }
  await press(/Contact page$/)
  await app.locator('body').waitFor()
  assert.equal(await focused(), 'Contact page')
  await press('More')
  await press('Users'); await onto('Email of someone to add'); await page.keyboard.type('kim@example.com'); await key('Enter')
  await page.locator('.made').waitFor()
  await screen('a new user')
  await press('Delete kim@example.com')
  assert.equal(await focused(), 'Delete kim@example.com')
  await key('Enter')
  await page.locator('.file-list li').waitFor({ state: 'detached' })
  assert.equal(await focused(), 'Users', 'the focus went away with a deleted row')
  await press('Emails'); await press('Connect')
  assert.equal(await focused(), 'Resend key')
  await screen('a form')
  await around()
  await page.setViewportSize({ width: 390, height: 800 })
  await screen('phone form')
  await press('Preview'); await screen('phone')
  console.log('ok  screens with people and forms in them, and a phone')

  assert.deepEqual([...wrong], [], 'found on the way')
  assert.deepEqual(errors, [])
  console.log(`ok  ${looked.size} stops show the focus, and names and contrast hold in light and dark`)
} catch (e) {
  await page.screenshot({ path: join(tmpdir(), 'failed-access.png') }).catch(() => {}); console.log([...wrong].join('\n'), errors); throw e
} finally { await cleanUp(home, [server], browser, model) }
