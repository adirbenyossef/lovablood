// node fuzz.mjs BROWSER NAME STEPS [SEED]: presses and types at random in out/fuzz-NAME, and after each step compares the page with what
// today's Vein draws from nothing for the same events. Also: an element whose whole path of names stays is the same element.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
const [browser, name, steps = 400, seed = 1] = process.argv.slice(2)
const { origin } = await serve()
const pw = createRequire('/opt/node22/lib/node_modules/')('playwright')
const b = await pw[browser].launch(), p = await b.newPage()
const errors = []; p.on('pageerror', e => errors.push(e.message))
await p.goto(`${origin}/out/${process.env.APP ?? "fuzz"}-${name}/?bare`); await p.waitForTimeout(500)
const r = await p.evaluate(async ({ steps, seed, app }) => {
  const { instance: { exports: w } } = await WebAssembly.instantiateStreaming(fetch(`/out/${app}-now/app.wasm`), {})
  w.__wasm_call_ctors?.()
  const s = w.vein_open(), at = w.blood_alloc(1 << 20, 16) >>> 0, root = document.getElementById('app')
  const html = () => new TextDecoder().decode(new Uint8Array(w.memory.buffer, at, w.vein_html(s, at, 1 << 20) >>> 0))
  const event = (k, i, t) => { const u = new TextEncoder().encode(t); new Uint8Array(w.memory.buffer, at, u.length).set(u); w.vein_event(s, k, BigInt(i), 0n, at, u.length) }
  const numbered = new Set(['data-click', 'data-input', 'data-close', 'data-hold', 'data-submit', 'data-enter'])
  const names = e => [...e.attributes].filter(a => a.name !== 'tabindex' && !(a.name === 'style' && a.value === '')).map(a => a.name + '=' + (numbered.has(a.name) ? '' : a.value)).sort().join('|')
  const differ = (x, y, where) => {
    if (x.nodeName !== y.nodeName) return `${where}: ${x.nodeName} for ${y.nodeName}`
    if (x.nodeType === 3) return x.data === y.data ? null : `${where}: text "${x.data}" for "${y.data}"`
    if (x.nodeType !== 1) return null
    if (names(x) !== names(y)) return `${where}: ${names(x)} FOR ${names(y)}`
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(x.nodeName) && x.value !== y.value) return `${where} ${x.nodeName}: value "${x.value}" for "${y.value}"`
    if (x.nodeName === 'TEXTAREA') return null
    const a = [...x.childNodes].filter(n => n.nodeType !== 3 || n.data), c = [...y.childNodes].filter(n => n.nodeType !== 3 || n.data)
    if (a.length !== c.length) return `${where}: ${a.length} children for ${c.length}`
    for (let i = 0; i < a.length; i++) { const d = differ(a[i], c[i], `${where}/${a[i].dataset?.key ?? a[i].nodeName}`); if (d) return d }
    return null
  }
  let z = seed * 2654435761 >>> 0
  const dice = n => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor(z / 4294967296 * n) }
  const path = e => { let p = e.localName; for (; e !== root; e = e.parentNode) { if (!e.dataset?.key) return null; p = e.localName + ':' + e.dataset.key + '>' + p } return p }
  const all = () => new Map([...root.querySelectorAll('[data-key]')].map(e => [path(e), e]).filter(x => x[0]))
  const out = { steps: 0, elements: 0, kept: 0, lost: 0, focusLost: 0, problem: null }
  const calm = async () => { for (let i = 0; i < 30; i++) await null; await new Promise(r => setTimeout(r, 0)) }
  { const e = root.querySelector('[data-key=salt]'); e.value = String(seed); e.dispatchEvent(new InputEvent('input', { bubbles: true })); await calm(); event(1, 0, String(seed)) }
  for (let i = 0; i < steps; i++) {
    const want = document.createElement('div'); want.innerHTML = html()
    const d = differ(root, Object.assign(want, { id: 'app' }), ''); if (d) { out.problem = `step ${i}: ${d}`; break }
    const before = all(), clicks = [...root.querySelectorAll('[data-click]')], inputs = [...root.querySelectorAll('[data-input]')]
    const gi = [...want.querySelectorAll('[data-input]')], gc = [...want.querySelectorAll('[data-click]')]
    if (inputs.length > 1 && dice(3) === 0) {
      const k = 1 + dice(inputs.length - 1), e = inputs[k], t = e.localName === 'select' ? String(dice(4)) : ['', 'é🩸', 'abc', '<b>&'][dice(4)]
      e.focus(); e.value = t; e.dispatchEvent(new InputEvent('input', { bubbles: true })); await calm(); event(1, gi[k].dataset.input, t)
    } else {
      const k = dice(5) ? 0 : dice(clicks.length), e = clicks[k]
      if (e.closest('[data-hold]') || e.disabled) { continue }
      if (e.type !== 'submit') { e.focus(); e.click(); await calm(); event(0, gc[k].dataset.click, '') }
    }
    const held = document.activeElement
    const after = all()
    for (const [p, e] of before) if (after.has(p)) after.get(p) === e ? out.kept++ : (out.lost++, out.firstLost ??= p)
    out.steps++; out.elements += after.size
  }
  return out
}, { steps: +steps, seed: +seed, app: process.env.APP ?? "fuzz" })
console.log(browser, name, 'seed', seed, JSON.stringify(r), errors.slice(0, 3).join(' | '))
process.exit(r.problem || errors.length ? 1 : 0)
