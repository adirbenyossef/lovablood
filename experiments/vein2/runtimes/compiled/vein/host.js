// Vein's browser host: the only JavaScript in a Lovablood app. It loads the WebAssembly module,
// copies the HTML that Blood draws into the page, and hands events back. App logic never goes here.
const enc = new TextEncoder(), dec = new TextDecoder()
const base = new URL('.', import.meta.url)
const root = document.getElementById('app')
const memory = new Map()

// The server drew the page and the model follows from `start`, so nothing has to be drawn here before something happens.
// The module comes when the first event needs it, or at once when the app asked for something to be done at the start.
let wasm = null, session, coming = null, dead = false
const waiting = []
function load() {
  return coming ??= WebAssembly.instantiateStreaming(fetch(new URL('app.wasm', base)), {}).then(async ({ instance }) => {
    wasm = instance.exports
    wasm.__wasm_call_ctors?.()
    session = wasm.vein_open()
    desk = wasm.blood_alloc(room, 16) >>> 0
    const told = resume()
    if (!root.firstElementChild) redraw()
    if (!told) step(call(255))
    // What `start` asked for and the browser answers by itself comes before what people did meanwhile.
    await null
    lists()
    for (const e of waiting.splice(0)) if (!(e[1] instanceof Element) || e[1].isConnected) send(...e)
  })
}

// The server already answered what `start` asked for, and the page shows it. Saying the same answers again brings the
// model to where the server's was, without drawing anything. What the server had to guess about this browser is looked
// up first, and when a guess was wrong the app starts over by itself. True when that was all.
function resume() {
  const node = document.getElementById('vein-log')
  if (!node) return false
  const { log } = JSON.parse(node.textContent), answers = new Map(log.map(a => [a[1], a])), rest = []
  node.remove()
  const fits = ([op, , , text, name]) => {
    if (op === 'load') { try { return (localStorage.getItem('vein:' + name) ?? '') === text } catch { return text === '' } }
    if (op === 'now') { const a = JSON.parse(text), b = moment(); return a.date === b.date && a.zone === b.zone }
    return op !== 'zone' || text === (Intl.DateTimeFormat().resolvedOptions().timeZone ?? '')
  }
  if (!log.every(fits)) { redraw(); return false }
  for (const todo = commands(call(255)); todo.length;) {
    const c = todo.shift(), a = answers.get(c.id)
    if (a && a[0] === c.op) todo.push(...commands(call(2, c.id, a[2], a[3]))); else rest.push(c)
  }
  start(rest)
  return true
}

function read(call) {
  let size = 65536
  for (;;) {
    const p = wasm.blood_alloc(size, 16) >>> 0
    const n = call(p, size) >>> 0
    const text = n <= size ? dec.decode(new Uint8Array(wasm.memory.buffer, p, n)) : null
    wasm.blood_free(p, size)
    if (text !== null) return text
    size = n
  }
}

// Everything that one event causes crosses once: see `vein_call` in web.blood. The room for it is kept and only grows.
let room = 65536, desk = 0
function call(kind, index = 0, status = 0, text = '', typed = '') {
  const a = enc.encode(text), b = typed ? enc.encode(typed) : '', size = a.length + b.length, p = size ? wasm.blood_alloc(size, 16) >>> 0 : 0
  if (p) { const to = new Uint8Array(wasm.memory.buffer, p, size); to.set(a); if (b) to.set(b, a.length) }
  let n = wasm.vein_call(session, kind, BigInt(kind < 2 ? a.length : index), BigInt(status), p, size, desk, room) >>> 0
  if (p) wasm.blood_free(p, size)
  if (n > room) {
    wasm.blood_free(desk, room)
    desk = wasm.blood_alloc(room = n * 1.25 >>> 0, 16) >>> 0
    n = wasm.vein_call(session, 255, 0n, 0n, 0, 0, desk, room) >>> 0
  }
  return n
}
// An element's keys from the outside in: how the app and the page speak about it.
function way(e) { const out = []; for (; e && e !== root; e = e.parentElement) if (e.dataset.key !== undefined) out.push(e.dataset.key); return out.reverse().join('\x1f') }
// `at` is the element for a click (0) and for new text (1), and a number for the rest.
function send(kind, at, status = 0, text = '') {
  if (dead) return
  if (!wasm) {
    // As today: pressing again what seemed not to answer counts once. Of what was typed the last counts.
    const old = kind < 2 ? waiting.findIndex(w => w[0] === kind && w[1] === at) : -1
    if (old >= 0) waiting.splice(old, 1)
    waiting.push([kind, at, status, text]); load(); return
  }
  try {
    step(kind < 2 ? call(kind, 0, status, way(at), text) : call(kind, at, status, text))
    if (kind === 1) agree(at)
  } catch (error) {
    dead = true
    document.body.dataset.crashed = 'true'
    parent !== window && parent.postMessage(JSON.stringify({ vein: 'crash', text: String(error) }), '*')
    throw error
  }
}

const wrong = what => { throw new Error('vein: ' + what) }
const move = Element.prototype.moveBefore ? (to, e, at) => { try { to.moveBefore(e, at) } catch { to.insertBefore(e, at) } } : (to, e, at) => to.insertBefore(e, at)
// A field shows what the app says, also when the app refused what was typed.
function agree(e) {
  if (!e.isConnected) return
  const to = e.localName === 'select' ? [...e.options].find(o => o.defaultSelected)?.value : e.localName === 'input' || e.localName === 'textarea' ? e.defaultValue : undefined
  if (to !== undefined && e.value !== to) e.value = to
}
// The whole page again, compared in the page: for a page that no server drew, and when a step didn't fit.
function redraw() { const html = signed(read((p, n) => wasm.vein_html(session, p, n))); if (root.firstElementChild) { root.dataset.redrawn = +(root.dataset.redrawn ?? 0) + 1; morph(root, html) } else root.innerHTML = html }

// The browser puts a table's rows into a body of their own.
const real_ = e => e.localName === 'table' && e.tBodies[0] && !e.tBodies[0].dataset.key ? e.tBodies[0] : e
const template = document.createElement('template')
function apply(words, text) {
  let i = 0, t = 0, at = root
  const end = words.length, path = [], maps = new Map(), asked = new Map()
  const str = () => { if (i >= end) wrong('a step is cut off'); const n = words[i++]; if (t + n > text.length) wrong('a text is cut off'); return text.slice(t, t += n) }
  // Few children are looked through, and many get an index once it pays.
  const find = key => {
    const all = real_(at), known = maps.get(all)
    // The index first: counting the children costs a walk over all of them after every change.
    if (known) return known.get(key) ?? wrong('no element ' + key)
    const n = asked.get(all) ?? 0
    let e
    if (n < 4) {
      asked.set(all, n + 1)
      if (all.childElementCount < 24) for (e = all.firstElementChild; e && e.dataset.key !== key;) e = e.nextElementSibling
      else e = all.querySelector(`:scope > [data-key="${CSS.escape(key)}"]`)
    } else {
      const m = new Map(); for (let c = all.firstElementChild; c; c = c.nextElementSibling) m.set(c.dataset.key, c)
      maps.set(all, m); e = m.get(key)
    }
    return e ?? wrong('no element ' + key)
  }
  while (i < end) {
    const op = words[i++]
    switch (op) {
      case 1: path.push(at); at = find(str()); break
      case 2: at = path.pop() ?? wrong('out of the page'); break
      case 3: { const e = find(str()); template.innerHTML = signed(str()); attributes(e, template.content.firstElementChild ?? wrong('no tag')); break }
      case 4: {
        let e = find(str()); const s = str()
        if ('hold' in e.dataset) e = e.firstElementChild
        if (e.localName === 'textarea') { e.defaultValue = s; if (e.value !== s) e.value = s }
        else if (e.firstChild?.nodeType === 3 && e.firstChild === e.lastChild) e.firstChild.data = s
        else e.textContent = s
        break
      }
      case 5: { const e = find(str()), s = str(); e.setAttribute('value', s); if (e.value !== s) e.value = s; break }
      case 6: {
        const e = find(str()), want = e.cloneNode(false)
        want.innerHTML = signed(str())
        const value = want.value
        children(e, want)
        if (e.localName === 'select' && e.value !== value) e.value = value
        break
      }
      case 7: { const e = find(str()); template.innerHTML = signed(str()); patch(e, template.content.firstElementChild ?? wrong('no tag')); break }
      case 8: { const key = str(), e = find(key); maps.get(real_(at))?.delete(key); e.remove(); break }
      case 9: if (at === root && path.length) wrong('not that'); real_(at).textContent = ''; maps.delete(real_(at)); break
      case 10: {
        const after = words[i++] ? find(str()) : null, all = real_(at), box = all.cloneNode(false)
        // Parsed in a container like its own, or the browser would throw away a row outside of a table.
        box.innerHTML = signed(str())
        const from = real_(box), f = document.createDocumentFragment(), m = maps.get(all)
        let c
        while ((c = from.firstChild)) { if (m && c.dataset) m.set(c.dataset.key, c); f.appendChild(c) }
        all.insertBefore(f, after ? after.nextSibling : all.firstChild)
        break
      }
      case 11: { const e = find(str()), after = words[i++] ? find(str()) : null, all = real_(at); move(all, e, after ? after.nextSibling : all.firstChild); break }
      default: wrong('no step ' + op)
    }
  }
}

function commands(n) {
  const head = new Uint32Array(wasm.memory.buffer, desk, 4), size = head[3]
  if (16 + head[1] + head[2] + size !== n) wrong('not a list of steps')
  return size ? JSON.parse(dec.decode(new Uint8Array(wasm.memory.buffer, desk + n - size, size))) : []
}
// What is watched first, so that a list which the same message asked for counts as watched.
function start(all) {
  for (const c of all) if (c.op === 'watch') watch(c.a, Number(c.b))
  for (const c of all) run(c)
}
function step(n) {
  const buffer = wasm.memory.buffer, head = new Uint32Array(buffer, desk, 4), a = head[1], b = head[2], lost = head[0] === 0x3f4e4956
  if (!lost && head[0] !== 0x334e4956 || a & 3) wrong('not a list of steps')
  const all = commands(n), text = b ? dec.decode(new Uint8Array(buffer, desk + 16 + a, b)) : ''
  // A copy, because a step may call into the app again.
  const words = new Uint32Array(buffer, desk + 16, a >> 2).slice()
  const had = root.contains(document.activeElement) && document.activeElement !== root ? document.activeElement : held
  if (lost) redraw()
  else if (a) try { apply(words, text) } catch (e) { console.warn(e.message); redraw() }
  settle(had)
  if (a || lost) { divideAll(); retip() }
  start(all)
  // What had the focus is gone, such as a button that was pressed. An open window keeps the focus even then.
  if (gone && over.length) focusOn(over.at(-1).node)
}

// A picture or a link in a preview sends neither a cookie nor a header, so there the address of an uploaded
// file says who is signed in. A real site never does this: its cookie is enough.
function signed(html) {
  const [, held] = self.origin === 'null' && window.name.match(/^vein:(\w+)$/) || []
  return held ? html.replace(/ (src|href)="(_files\/\w+)"/g, ` $1="$2?session=${held}"`) : html
}

// The windows and menus that are open, drawn by `dialog` and `popup`, and what had the focus before each.
// Whatever opens takes the focus, and gives it back when it is gone.
const over = []
let gone = false
// What had the focus when it was switched off. The browser takes the focus away then, and `settle` gives it back
// once it is on again, unless the person went elsewhere meanwhile, also to the page around a preview.
let held = null
const letGo = () => { held = null }
addEventListener('focusin', letGo)
addEventListener('pointerdown', letGo, true)
if (parent !== window) addEventListener('blur', letGo)
function settle(had) {
  let back = had
  for (const w of over.splice(0).reverse()) {
    if (w.node.isConnected) over.unshift(w)
    else if (!back?.isConnected) back = w.from
    // Who comes back to a button from its menu knows what it is.
    if (!w.node.isConnected) quiet = tippable(back)
  }
  const fresh = [...root.querySelectorAll('[data-close]')].filter(n => !over.some(w => w.node === n))
  for (const node of fresh) over.push({ node, from: back })
  if (fresh.length) back = fresh.at(-1)
  // An element that only moved lost the focus too.
  if (back?.isConnected && document.activeElement !== back) back.focus({ preventScroll: back === held })
  gone = !!had && !back?.isConnected
  held = back?.isConnected && back.matches(':disabled') ? back : null
}
const reachable = 'a[href], button, input, select, textarea, summary, iframe, [tabindex]:not([tabindex="-1"])'
addEventListener('keydown', e => {
  // Holding Enter must not press what gets the focus next.
  if (e.key === 'Enter' && e.repeat && e.target.closest?.('button, a')) { e.preventDefault(); return }
  const top = over.at(-1)?.node
  if (!top || e.isComposing) return
  if (e.key === 'Escape') { e.preventDefault(); send(0, top) }
  if (e.key !== 'Tab') return
  const stops = [...top.querySelectorAll(reachable)].filter(n => !n.matches(':disabled') && (n.checkVisibility?.() ?? true)), now = document.activeElement
  // From a button that is off for now, Tab goes on from its place.
  if (!top.contains(now) && top.contains(held)) {
    const from = n => held.compareDocumentPosition(n), after = stops.find(n => from(n) & 4), before = stops.findLast(n => from(n) & 2)
    e.preventDefault()
    ;(e.shiftKey ? before ?? stops.at(-1) : after ?? stops[0])?.focus()
    return
  }
  const end = e.shiftKey ? stops[0] : stops.at(-1)
  if (top.contains(now) && now !== end && !(e.shiftKey && now === top)) return
  e.preventDefault()
  ;(e.shiftKey ? stops.at(-1) : stops[0])?.focus()
})
function focusOn(n) {
  if (n?.dataset.files) n = n.querySelector('input')
  // A heading or a part of the page takes the focus only from here, not with Tab.
  if (n && n.tabIndex < 0 && !n.hasAttribute('tabindex')) n.tabIndex = -1
  n?.focus()
}

// Updates the page in place so that focus, selection, scrolling and frames survive a redraw.
function morph(target, html) {
  const next = document.createElement(target.tagName)
  next.innerHTML = html
  children(target, next)
}
function children(from, to) {
  // What is gone goes first, so that nothing behind it has to move: a frame that moves starts again.
  const id = n => n.dataset?.key && n.tagName + n.dataset.key, wanted = new Set([...to.childNodes].map(id))
  for (const n of [...from.childNodes]) if (id(n) && !wanted.has(id(n))) n.remove()
  const keyed = new Map()
  for (const n of from.childNodes) if (n.dataset?.key) keyed.set(n.tagName + n.dataset.key, n)
  let at = from.firstChild
  for (const want of [...to.childNodes]) {
    let have = want.dataset?.key ? keyed.get(want.tagName + want.dataset.key) : null
    if (!have && at && at.nodeName === want.nodeName && !at.dataset?.key && !want.dataset?.key) have = at
    if (!have) { from.insertBefore(want, at); continue }
    if (have === at) at = at.nextSibling
    else from.insertBefore(have, at)
    patch(have, want)
  }
  while (at) { const old = at; at = at.nextSibling; old.remove() }
}
const MARKS = ['data-click', 'data-input', 'data-submit', 'data-hold', 'data-close']
function attributes(have, want) {
  // Whether a <details> is open is up to the reader, so a redraw leaves it alone. Without its tabindex a heading would lose the focus.
  const stays = a => a.name === 'open' && have.localName === 'details' || a.name === 'tabindex' && have === document.activeElement
    || ['style', 'data-dragging'].includes(a.name) && 'feel' in have.dataset || ['aria-valuenow', 'data-dragging', 'data-gliding'].includes(a.name) && 'divide' in have.dataset || ['style', 'data-shown', 'data-gliding', 'data-side'].includes(a.name) && 'tips' in have.dataset || ['data-holding', 'data-armed'].includes(a.name) && 'hold' in have.dataset
  for (const a of [...have.attributes]) if (!want.hasAttribute(a.name) && !stays(a) && !(a.name === 'value' && have.localName === 'input' && !want.hasAttribute('value'))) have.removeAttribute(a.name)
  for (const a of want.attributes) if (have.getAttribute(a.name) !== a.value && !(MARKS.includes(a.name) && have.hasAttribute(a.name))) have.setAttribute(a.name, a.value)
}
function patch(have, want) {
  if (have.nodeType !== 1) { if (have.data !== want.data) have.data = want.data; return }
  attributes(have, want)
  if (have.tagName === 'TEXTAREA') { if (have.defaultValue !== want.defaultValue) have.defaultValue = want.defaultValue; if (have.value !== want.value) have.value = want.value; return }
  if (have.tagName === 'INPUT') { if (have.value !== want.value) have.value = want.value; return }
  if (have.tagName === 'IFRAME' || 'tips' in have.dataset) return
  children(have, want)
  if (have.tagName === 'SELECT' && have.value !== want.value) have.value = want.value
}

// Asks the app's own server. On a real site a cookie that no script can read says who is signed in. A
// preview's frame has no cookies, so there the frame's name holds the session across reloads.
async function server(path, init) {
  const headers = { 'x-lovablood': '1', ...init.headers }
  // Only this app's own addresses begin like this. The session goes nowhere else.
  const mine = path.startsWith('_')
  if (mine && window.name.startsWith('vein:')) headers['x-session'] = window.name.slice(5)
  const r = await fetch(new URL(path, base), { ...init, headers })
  const session = r.headers.get('x-session')
  if (mine && session !== null) window.name = 'vein:' + session
  return r
}

// Pages. The app says which it has, and this keeps the address, the title and the Back button in step.
// A preview has no address of its own, so there the page is only remembered.
let routes = null
const real = self.origin !== 'null'
let here = real ? location.pathname : '/'
const title = document.documentElement.dataset.title ?? document.title
function arrive(path, first = false) {
  here = path.split(/[?#]/)[0]
  send(3, 0, 0, here)
  const fits = p => p.path === here || (p.path.endsWith('/*') && here.startsWith(p.path.slice(0, -1)))
  const name = (routes.find(p => p.path === here) ?? routes.find(fits))?.name
  document.title = name && here !== '/' ? `${name} · ${title}` : title
  if (!first) scrollTo(0, 0)
  if (parent !== window) parent.postMessage(JSON.stringify({ vein: 'pages', pages: routes, at: here, first }), '*')
}
function go(path) {
  if (!routes || !/^\/(?!\/)/.test(path)) return
  if (real && path !== location.pathname + location.search) history.pushState(null, '', path)
  arrive(path)
  count()
}
addEventListener('popstate', () => { if (routes) { arrive(location.pathname, true); count() } })
// Tells the app's own server that a page was opened, when the app counts visits. Nothing is stored
// in the browser, and of the page someone came from only the site's name is sent.
function count(source = '') {
  if (!real || document.documentElement.dataset.visits === undefined) return
  server('_data/visit', { method: 'POST', keepalive: true, body: JSON.stringify({ path: location.pathname, source }) }).catch(() => {})
}
// Asks the app's own server to do the jobs that are due, so that it catches up while the page is open.
// The server alone decides what is due. Nothing waits for the answer.
function askForJobs() {
  if (real && document.documentElement.dataset.jobs !== undefined) server('_jobs', { method: 'POST' }).catch(() => {})
}
function cameFrom() {
  // Reloading a page isn't coming to it again.
  if (performance.getEntriesByType('navigation')[0]?.type === 'reload') return ''
  const named = new URLSearchParams(location.search).get('utm_source')
  if (named) return named
  try { const from = new URL(document.referrer); return from.host === location.host ? '' : from.host.replace(/^www\./, '') } catch { return '' }
}
root.addEventListener('click', e => {
  if (!routes || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const to = e.target.closest('a[href]')?.getAttribute('href')
  if (to === '#') e.preventDefault()
  if (to && /^\/(?![\/_])/.test(to)) { e.preventDefault(); go(to) }
})

// Watched tables. The page asks one short question for all of them, and no connection stays open, because that would
// keep a published app's server running. `mark` is the server's word for what the page has of a table: none yet when
// undefined, and unknown when empty, which brings a message with the next answer.
const watched = new Map(), unmarked = new Set()
let timer, question = null, asked = 0, touched = Date.now(), slower = 0
function watch(name, index) {
  if (watched.has(name)) return
  if (!watched.size) asked = Date.now()
  watched.set(name, { index, mark: unmarked.has(name) ? '' : undefined })
  plan()
}
// Two lists with different marks, or one that got lost: the app may show something old.
function listed(seen, mark) { seen.mark = mark && (seen.mark ?? mark) === mark ? mark : '' }
// Every 3 seconds while something happens, and after half a minute without that slowly up to 30.
function plan() {
  clearTimeout(timer)
  if (!watched.size || question || document.hidden || dead) return
  const now = Date.now(), wait = Math.max(slower, Math.min(30, Math.max(3, (now - touched) / 10000)))
  timer = setTimeout(ask, Math.max(0, asked + wait * 1000 - now))
}
async function ask() {
  question?.abort()
  const mine = question = new AbortController(), late = setTimeout(() => mine.abort(), 20000)
  clearTimeout(timer)
  asked = Date.now()
  let news = {}
  try {
    const tables = [...watched].map(([name, w]) => ({ name, mark: w.mark ?? '' }))
    const r = await server('_data/changes', { method: 'POST', body: JSON.stringify({ tables }), signal: mine.signal })
    if (!r.ok) throw r
    const { marks = {}, wait = 0 } = await r.json()
    news = marks
    slower = wait
  } catch { slower = Math.min(30, Math.max(3, slower * 2)) }
  clearTimeout(late)
  // A newer question took over.
  if (question !== mine) return
  question = null
  for (const name in news) {
    const w = watched.get(name), first = w.mark === undefined
    if (w.mark === news[name]) continue
    w.mark = news[name]
    if (first) continue
    touched = Date.now()
    send(4, w.index, 200, name)
  }
  plan()
}
for (const what of ['pointerdown', 'keydown', 'wheel']) addEventListener(what, () => { touched = Date.now(); plan() }, { capture: true, passive: true })
// A hidden page asks nothing, and asks at once when it is back.
const back = () => { if (document.hidden) plan(); else if (watched.size) { touched = Date.now(); ask() } }
document.addEventListener('visibilitychange', back)
addEventListener('online', back)

// The device's clock, as `vein.Moment` in app.blood.
function moment() {
  const d = new Date(), two = n => String(n).padStart(2, '0')
  const year = d.getFullYear(), month = d.getMonth() + 1, day = d.getDate()
  return {
    date: `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}`, year, month, day,
    weekday: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d.getDay()],
    hour: d.getHours(), minute: d.getMinutes(), ms: d.getTime(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
  }
}
// A whole number from `low` to `high`. Values past the last full round are drawn again, or small numbers
// would come more often.
function random(low, high) {
  const all = 2n ** 64n, count = high - low + 1n
  for (;;) {
    const [n] = crypto.getRandomValues(new BigUint64Array(1))
    if (n < all - all % count) return low + n % count
  }
}

const byKey = key => root.querySelector(`[data-key="${CSS.escape(key)}"]`)

// Apps show the body of whatever failed, so the app's own server not answering needs a sentence too.
const NO_ANSWER = 'There was no answer. Check your connection and try again.'
async function run(c) {
  const answer = (status, text) => send(2, c.id, status, text)
  if (c.op === 'after') setTimeout(() => answer(0, ''), Number(c.a))
  else if (c.op === 'fetch') {
    try {
      const url = new URL(c.b, base), init = { method: c.a }
      // Only the app's own server wants this header. A public API that isn't told about it refuses the request.
      if (url.origin === base.origin) init.headers = { 'x-lovablood': '1' }
      if (c.a !== 'GET') init.body = c.c
      const r = await fetch(url, init)
      answer(r.status, await r.text())
    } catch { answer(0, '') }
  } else if (c.op === 'buy') {
    try {
      const r = await server('_data/buy', { method: 'POST', body: c.a }), text = await r.text(), url = r.ok ? JSON.parse(text).url : ''
      answer(r.status, r.ok ? '' : text)
      // Stripe's page doesn't open inside a frame, so there the parent page offers it.
      if (r.ok && url.startsWith('https://')) { if (parent === window) location.assign(url); else parent.postMessage(JSON.stringify({ vein: 'pay', text: url }), '*') }
    } catch { answer(0, NO_ANSWER) }
  } else if (c.op === 'data') {
    const name = c.a === 'list' && JSON.parse(c.b).table, seen = watched.get(name)
    if (name && !seen) unmarked.add(name)
    try {
      const r = await server('_data/' + c.a + (seen ? '?marks' : ''), { method: 'POST', body: c.b }), text = await r.text()
      if (seen) listed(seen, r.headers.get('x-mark'))
      answer(r.status, text)
    } catch { if (seen) listed(seen, null); answer(0, NO_ANSWER) }
  } else if (c.op === 'save') {
    try { localStorage.setItem('vein:' + c.a, c.b) } catch { memory.set(c.a, c.b) }
  } else if (c.op === 'load') {
    let value
    try { value = localStorage.getItem('vein:' + c.a) } catch { value = memory.get(c.a) }
    queueMicrotask(() => answer(200, value ?? ''))
  } else if (c.op === 'zone') queueMicrotask(() => answer(200, Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''))
  else if (c.op === 'now') queueMicrotask(() => answer(200, JSON.stringify(moment())))
  else if (c.op === 'random') queueMicrotask(() => answer(200, String(random(BigInt(c.a), BigInt(c.b)))))
  else if (c.op === 'post') {
    const frame = root.querySelector(`iframe[data-key="${CSS.escape(c.a)}"]`)
    frame?.contentWindow?.postMessage(c.b, '*')
  }
  else if (c.op === 'copy') {
    try { await navigator.clipboard.writeText(c.a); answer(200, '') } catch { answer(0, '') }
  }
  else if (c.op === 'open') location.assign(new URL(c.a, location.href))
  else if (c.op === 'pages') { routes = JSON.parse(c.a); arrive(here, true) }
  else if (c.op === 'go') go(c.a)
  else if (c.op === 'focus') { if (!c.b || gone) { gone = false; focusOn(byKey(c.a)) } }
  else if (c.op === 'scroll') { const n = byKey(c.a); if (n) n.scrollTop = n.scrollHeight }
}

root.addEventListener('click', e => {
  const t = e.target.closest('[data-click]')
  if (t && !t.matches(':disabled')) send(0, t)
})

// Hold to confirm. The message goes only after the whole time, and letting go earlier takes it back.
const HOLD = 900
let holding = null
function release() {
  if (!holding) return
  clearTimeout(holding.timer)
  delete holding.node.dataset.holding
  holding = null
}
function hold(node) {
  release()
  node.dataset.holding = ''
  holding = { node, timer: setTimeout(() => { release(); if (node.isConnected && node.matches(':enabled')) send(0, node) }, HOLD) }
}
const holds = e => e.target.closest?.('[data-hold]:enabled')
root.addEventListener('pointerdown', e => { const b = !e.button && holds(e); if (b) hold(b) })
root.addEventListener('pointerout', e => { if (holding && !holding.node.contains(e.relatedTarget)) release() })
root.addEventListener('contextmenu', e => { if (holds(e)) e.preventDefault() })
for (const what of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(what, release)
root.addEventListener('keydown', e => {
  const b = (e.key === 'Enter' || e.key === ' ') && holds(e)
  if (!b) return
  // Without this the key would also press the button.
  e.preventDefault()
  if (!e.repeat) hold(b)
})
// Firefox presses the button when Space comes up, whatever keydown said.
root.addEventListener('keyup', e => { if (e.key === ' ' && e.target.closest?.('[data-hold]')) e.preventDefault() })
// A screen reader presses without a pointer or a key, and can't hold: there the second press counts.
root.addEventListener('click', e => {
  const b = !e.detail && holds(e)
  if (!b) return
  if ('armed' in b.dataset) { delete b.dataset.armed; send(0, b); return }
  b.dataset.armed = ''
  setTimeout(() => delete b.dataset.armed, 5000)
})

// What `feel` asks for. The host says where the pointer is, and the app's style decides what that looks like.
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const put = (node, vars) => { for (const name in vars) node.style.setProperty('--' + name, vars[name]) }
let leaning = null, dragged = null
function rest() { if (leaning) put(leaning.node, { x: 0, y: 0 }); leaning = null }
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || calm.matches) return
  const REACH = 28, near = b => e.clientX > b.left - REACH && e.clientX < b.right + REACH && e.clientY > b.top - REACH && e.clientY < b.bottom + REACH
  // The place is measured once, before it leans, or it would run after itself.
  if (leaning && !(leaning.node.isConnected && near(leaning.box))) rest()
  if (!leaning) for (const node of root.querySelectorAll('[data-feel="lean"]')) { const box = node.getBoundingClientRect(); if (near(box)) { leaning = { node, box }; break } }
  if (!leaning) return
  const { node, box } = leaning, part = (at, from, size) => Math.max(-1, Math.min(1, (at - from - size / 2) / (size / 2 + REACH))).toFixed(3)
  put(node, { x: part(e.clientX, box.left, box.width), y: part(e.clientY, box.top, box.height) })
}, { passive: true })
document.documentElement.addEventListener('pointerleave', rest)
addEventListener('scroll', rest, { capture: true, passive: true })

root.addEventListener('pointerdown', e => {
  const node = !e.button && e.target.closest('[data-feel="drag"]')
  if (!node) return
  e.preventDefault()
  node.setPointerCapture(e.pointerId)
  const now = name => parseFloat(node.style.getPropertyValue('--' + name)) || 0, box = node.getBoundingClientRect(), all = node.parentElement.getBoundingClientRect()
  // It stays inside its container, so nobody can lose it.
  const x = now('x'), y = now('y'), within = (to, low, high) => Math.max(low, Math.min(Math.max(low, high), to))
  dragged = { node, id: e.pointerId, last: e.clientX, speed: 0, to: p => put(node, {
    x: within(x + p.clientX - e.clientX, x + all.left - box.left, x + all.right - box.right) + 'px',
    y: within(y + p.clientY - e.clientY, y + all.top - box.top, y + all.bottom - box.bottom) + 'px' }) }
  node.dataset.dragging = ''
  requestAnimationFrame(swing)
})
// The faster it goes, the further it hangs back. Held still, it comes upright again.
function swing() {
  if (!dragged) return
  dragged.speed *= 0.86
  put(dragged.node, { tilt: (calm.matches ? 0 : Math.max(-24, Math.min(24, dragged.speed * 1.4))).toFixed(2) + 'deg' })
  requestAnimationFrame(swing)
}
addEventListener('pointermove', e => {
  if (e.pointerId !== dragged?.id) return
  dragged.speed += (e.clientX - dragged.last) * 0.25
  dragged.last = e.clientX
  dragged.to(e)
})
for (const what of ['pointerup', 'pointercancel']) addEventListener(what, e => {
  if (e.pointerId !== dragged?.id) return
  put(dragged.node, { tilt: '0deg' })
  delete dragged.node.dataset.dragging
  dragged = null
})

// The bubble of `tips`. Once one was there it is warm, and the next one comes at once.
let tipped = null, tipping = 0, warm = 0, quiet = null
const bubble = () => root.querySelector('[data-tips]')
// The words of an element that nobody can read: they have no size, or go beyond its edge.
function unread(node) {
  const all = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), edge = node.getBoundingClientRect().right, out = []
  while (all.nextNode()) {
    const words = document.createRange(), text = all.currentNode, end = Math.min(edge, text.parentNode.getBoundingClientRect().right) + 1
    words.selectNodeContents(text)
    const at = [...words.getClientRects()]
    if (text.data.trim() && !(at.length && at.every(r => r.width > 2 && r.right <= end))) out.push(text.data.trim())
  }
  return out.join(' ')
}
function tipOf(node) {
  // The browser's own would come too.
  if (node.title) { node.dataset.title = node.title; node.removeAttribute('title') }
  if (node.ariaExpanded === 'true') return ''
  const words = unread(node)
  return node.dataset.tip || (words || !node.textContent.trim() ? node.ariaLabel || node.dataset.title || words : '')
}
function tip(node) {
  // Away from it before the first one came, which then doesn't come.
  if (!node && !tipped) return clearTimeout(tipping)
  if (node === tipped || node && node === quiet) return
  quiet = null
  clearTimeout(tipping)
  const show = bubble(), text = show && node ? tipOf(node) : ''
  if (!text) return untip()
  const ready = tipped || Date.now() - warm < 400
  tipping = setTimeout(() => place(node, text), ready ? 0 : 450)
}
function place(node, text) {
  const show = bubble()
  if (!show || !node.isConnected) return untip()
  show.toggleAttribute('data-gliding', !!tipped)
  tipped = node
  show.textContent = text
  const a = node.getBoundingClientRect(), b = { width: show.offsetWidth, height: show.offsetHeight }, GAP = 8
  let side = getComputedStyle(node).getPropertyValue('--tip-side').trim() || 'bottom'
  if (side === 'bottom' && a.bottom + GAP + b.height > innerHeight - 4) side = 'top'
  if (side === 'top' && a.top - GAP - b.height < 4) side = 'bottom'
  const inside = (at, size, all) => Math.round(Math.max(8, Math.min(at, all - size - 8)))
  show.dataset.side = side
  show.style.left = (side === 'right' ? a.right + GAP : inside(a.left + a.width / 2 - b.width / 2, b.width, innerWidth)) + 'px'
  show.style.top = (side === 'right' ? inside(a.top + a.height / 2 - b.height / 2, b.height, innerHeight) : side === 'top' ? a.top - GAP - b.height : a.bottom + GAP) + 'px'
  show.dataset.shown = ''
}
function untip() {
  clearTimeout(tipping)
  if (tipped) { warm = Date.now(); bubble()?.removeAttribute('data-shown') }
  tipped = null
}
// After a redraw, what it names may be gone or have another name.
function retip() {
  if (!tipped) return
  const text = tipped.isConnected ? tipOf(tipped) : ''
  if (!text) untip()
  else if (bubble()?.textContent !== text) place(tipped, text)
}
const tippable = n => n?.closest?.('[data-tip], button, a[href], label[data-files]')
addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !dividing) tip(tippable(e.target)) })
document.documentElement.addEventListener('pointerleave', untip)
addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) tip(tippable(e.target)) })
addEventListener('focusout', untip)
// What was pressed has done its work, so it stays without one until the pointer comes back.
addEventListener('pointerdown', e => { quiet = tippable(e.target); untip(); warm = 0 }, true)
addEventListener('keydown', e => { if (['Escape', 'Enter', ' '].includes(e.key)) untip() }, true)
for (const what of ['scroll', 'blur', 'resize']) addEventListener(what, untip, { capture: what === 'scroll', passive: true })

// A divider sizes what is before it. The app's style sets the limits, so the sizes are read back from the page.
let dividing = null
const sizes = node => [node.previousElementSibling, node.nextElementSibling].map(n => Math.round(n?.getBoundingClientRect().width ?? 0))
function divide(node, size) {
  const style = document.documentElement.style, name = '--divide-' + node.dataset.key
  if (size > 0) style.setProperty(name, size + 'px')
  else style.removeProperty(name)
  const [before, after] = sizes(node)
  style.setProperty(name + '-rest', after)
  node.setAttribute('aria-valuenow', Math.round(100 * before / (before + after || 1)))
  return before
}
// Goes there in one go, and then once more from where it was, so that the style can let it glide.
function glide(node, size) {
  const from = +node.dataset.divide
  clearTimeout(node.gliding)
  delete node.dataset.gliding
  const to = divide(node, size) && size && sizes(node)[0], rest = sizes(node)[1]
  document.documentElement.style.setProperty('--divide-' + node.dataset.key, from ? from + 'px' : 'initial')
  sizes(node)
  node.dataset.gliding = ''
  node.gliding = setTimeout(() => { delete node.dataset.gliding }, 400)
  divide(node, to)
  document.documentElement.style.setProperty('--divide-' + node.dataset.key + '-rest', rest)
  keep(node, to)
}
function keep(node, size) {
  node.dataset.divide = size
  send(1, node, 0, String(size))
}
function divideAll() {
  for (const node of root.querySelectorAll('[data-divide]')) {
    const now = document.documentElement.style.getPropertyValue('--divide-' + node.dataset.key) || '0px'
    if (dividing?.node !== node && !(node.hasAttribute('aria-valuenow') && now === node.dataset.divide + 'px')) divide(node, +node.dataset.divide)
  }
}
root.addEventListener('pointerdown', e => {
  const node = !e.button && e.target.closest('[data-divide]')
  if (!node) return
  e.preventDefault()
  node.focus({ focusVisible: false })
  // Otherwise a frame beside it would take the pointer.
  node.setPointerCapture(e.pointerId)
  dividing = { node, id: e.pointerId, from: sizes(node)[0], x: e.clientX, to: 0, drawn: 0 }
})
addEventListener('pointermove', e => {
  if (e.pointerId !== dividing?.id || e.clientX === dividing.x && !dividing.to) return
  dividing.node.dataset.dragging = ''
  dividing.to = Math.max(1, dividing.from + e.clientX - dividing.x)
  // A mouse moves more often than the screen is drawn.
  dividing.drawn ||= requestAnimationFrame(() => { if (dividing) { dividing.drawn = 0; divide(dividing.node, dividing.to) } })
})
for (const what of ['pointerup', 'pointercancel']) addEventListener(what, e => {
  if (e.pointerId !== dividing?.id) return
  const { node, to } = dividing
  dividing = null
  delete node.dataset.dragging
  if (to && node.isConnected) { const size = divide(node, to); divide(node, size); keep(node, size) }
})
root.addEventListener('dblclick', e => { const node = e.target.closest('[data-divide]'); if (node) glide(node, 0) })
root.addEventListener('keydown', e => {
  const node = e.target.closest?.('[data-divide]')
  if (!node || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  // From where it is going, also while it is still on its way.
  const now = +node.dataset.divide || sizes(node)[0], step = e.shiftKey ? 64 : 16
  glide(node, Math.max(1, { ArrowLeft: now - step, ArrowRight: now + step, Home: 1, End: innerWidth }[e.key]))
})

const input = e => { const t = e.target.closest('[data-input]'); if (t && t.tagName !== 'IFRAME' && !t.dataset.files) send(1, t, 0, t.value) }
root.addEventListener('input', input)

// Files: chosen, pasted or dropped. Their bytes go straight to the server, never through the app.
let uploads = 0
const zone = node => (node.closest?.('form') ?? root).querySelector('[data-files]') ?? root.querySelector('[data-files]')
async function upload(to, list) {
  if (to.querySelector('input').matches(':disabled')) return
  const url = to.dataset.files, kinds = to.querySelector('input').accept.split(',').map(s => s.trim()).filter(Boolean)
  const fits = f => !kinds.length || kinds.some(k => k.startsWith('.') ? f.name.toLowerCase().endsWith(k) : k.endsWith('/*') ? f.type.startsWith(k.slice(0, -1)) : f.type === k)
  for (const file of [...list].filter(fits)) {
    const id = ++uploads, name = file.name || 'pasted'
    const tell = more => {
      const now = root.querySelector(`[data-files="${CSS.escape(url)}"]`)
      if (now) send(1, now, 0, JSON.stringify({ id, name, status: 0, body: '', done: false, ...more }))
    }
    tell({})
    try {
      const body = await lighter(file)
      const r = await server(url + '?name=' + encodeURIComponent(name), { method: 'POST', headers: { 'content-type': body.type || 'application/octet-stream' }, body })
      tell({ status: r.status, body: await r.text(), done: true })
    } catch { tell({ done: true }) }
  }
}
// Photos and large screenshots are far bigger than a screen needs.
async function lighter(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file
  try {
    const picture = await createImageBitmap(file), scale = Math.min(1, 2000 / Math.max(picture.width, picture.height))
    if (scale === 1 && file.size < 3e6) return file
    const c = document.createElement('canvas')
    c.width = Math.round(picture.width * scale); c.height = Math.round(picture.height * scale)
    c.getContext('2d').drawImage(picture, 0, 0, c.width, c.height)
    const as = (type, q) => new Promise(done => c.toBlob(done, type, q))
    const same = await as(file.type, 0.9)
    return same.size < 3e6 ? same : await as('image/jpeg', 0.85)
  } catch { return file }
}
// Speech: the browser listens and this passes on the words.
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition
if (!Recognition) document.documentElement.classList.add('no-voice')
let listening = null
function listen(key) {
  if (listening) { listening.stop(); return }
  const tell = more => { const b = byKey(key); if (b) send(1, b, 0, JSON.stringify({ on: listening !== null, text: '', problem: '', ...more })) }
  const ear = listening = new Recognition()
  ear.continuous = true
  ear.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) tell({ text: e.results[i][0].transcript.trim() }) }
  ear.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') tell({ problem: e.error }) }
  ear.onend = () => { listening = null; tell({}) }
  try { ear.start(); tell({}) } catch { listening = null; tell({ problem: 'start' }) }
}
root.addEventListener('click', e => { const b = e.target.closest('[data-voice]:enabled'); if (b) listen(b.dataset.key) })
root.addEventListener('change', e => {
  const to = e.target.type === 'file' && e.target.closest('[data-files]')
  if (to) { upload(to, [...e.target.files]); e.target.value = '' }
})
root.addEventListener('paste', e => {
  const to = e.clipboardData?.files.length && zone(e.target)
  if (to) { e.preventDefault(); upload(to, e.clipboardData.files) }
})
const carries = e => e.dataTransfer?.types.includes('Files') && zone(document.body)
addEventListener('dragover', e => { if (carries(e)) { e.preventDefault(); document.body.dataset.dropping = 'true' } })
addEventListener('dragleave', e => { if (!e.relatedTarget) delete document.body.dataset.dropping })
addEventListener('drop', e => {
  delete document.body.dataset.dropping
  const to = carries(e) && zone(e.target)
  if (to) { e.preventDefault(); upload(to, e.dataTransfer.files) }
})
// A form that is switched off has no message to send.
root.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.submit !== undefined) send(0, e.target) })
// Browsers send a form with two fields only through a submit button, and Vein draws none. Enter opens a choice of files or colors.
root.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('textarea:enabled, input:enabled:not([type=file], [type=color])') && e.target.form) {
    e.preventDefault()
    e.target.form.requestSubmit()
  }
})

let look
addEventListener('message', e => {
  if (e.source === parent && parent !== window) {
    // CSS that Lovablood tries before it is saved. Only a preview takes it, never an app on a site of its own.
    if (!real && typeof e.data === 'string' && e.data.startsWith('look:')) {
      if (!look) { look = document.head.appendChild(document.createElement('style')); look.id = 'vein-look' }
      look.textContent = e.data.slice(5)
    }
    if (typeof e.data === 'string' && e.data.startsWith('go:')) go(e.data.slice(3))
    if (e.data === 'audit') audit().then(all => parent.postMessage(JSON.stringify({ vein: 'audit', audit: all }), '*'))
    return
  }
  for (const f of root.querySelectorAll('iframe[data-input]'))
    if (e.source === f.contentWindow && typeof e.data === 'string') send(1, f, 0, e.data)
})

// What a search engine would read on each page, for Lovablood's SEO screen. Each page is drawn once in
// a session of its own, and nothing that it asks for is run.
async function audit() {
  await load()
  const list = routes?.filter(p => !p.path.endsWith('*')) ?? [{ path: '/', name: '' }]
  return list.map(p => {
    const s = wasm.vein_open(), bytes = enc.encode(p.path), at = wasm.blood_alloc(bytes.length, 16) >>> 0
    new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes)
    if (routes) wasm.vein_call(s, 3, 0n, 0n, at, bytes.length, desk, room)
    wasm.blood_free(at, bytes.length)
    const box = document.createElement('template')
    box.innerHTML = read((q, n) => wasm.vein_html(s, q, n))
    const { title = '', about = '', picture = '' } = wasm.vein_about ? JSON.parse(read((q, n) => wasm.vein_about(s, q, n))) : {}
    return {
      path: p.path, name: p.name, title, about, picture,
      headings: box.content.querySelectorAll('h1').length,
      silent: [...box.content.querySelectorAll('img')].filter(i => !i.alt).length,
      words: box.content.textContent.split(/\s+/).filter(Boolean).length,
    }
  })
}

// Long lists: `rows` draws what is in sight and some more, and asks for other rows before those come to an end.
const shown = new WeakMap()
function sight(list) {
  const high = +list.dataset.rows, total = +list.dataset.total, first = Math.floor(list.scrollTop / high), n = Math.ceil(list.clientHeight / high)
  const has = shown.get(list) ?? { from: 0, count: 40 }, from = Math.min(has.from, Math.max(0, total - has.count)), end = from + has.count, spare = Math.min(4, n)
  if ((from === 0 || first - spare >= from) && (end >= total || first + n + spare <= end)) return
  const more = Math.max(10, n >> 1), at = Math.max(0, first - more), count = n + 2 * more
  if (at === has.from && count === has.count) return
  shown.set(list, { from: at, count })
  send(5, at, count, list.dataset.key)
}
root.addEventListener('scroll', e => { if (e.target.dataset?.rows) sight(e.target) }, { capture: true, passive: true })
const lists = () => { for (const list of root.querySelectorAll('[data-rows]')) sight(list) }
addEventListener('resize', lists)

// What was pressed and typed before this file was here: see boot.js. Without that file the page looks after itself.
const before = window.vein ?? []
window.vein = null
load()
for (const [kind, e, text] of before) {
  if (!e.isConnected) continue
  if (kind === 1) send(1, e, 0, text)
  else if (kind === 2) { if (e.dataset.submit !== undefined) send(0, e) }
  else { const b = e.closest('[data-click]'); if (b && !b.matches(':disabled')) send(0, b) }
}
settle(null)
divideAll()
count(cameFrom())
askForJobs()
if (parent !== window) parent.postMessage(JSON.stringify({ vein: 'ready' }), '*')

// For the harness: waits until the module is there.
export const ready = load, whole = () => signed(read((p, n) => wasm.vein_html(session, p, n)))
