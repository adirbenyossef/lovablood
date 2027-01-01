// node same.mjs BROWSER APP-RUNTIME STEPS [SEED]: presses and types at random in a real app. After each event the page has to equal what
// the app draws from nothing for its state at that moment. This is the test that the tool missed no dependency.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
import { weather } from './weather.mjs'
const [browser, name, steps = 300, seed = 1] = process.argv.slice(2)
const { origin } = await serve({ routes: { '/meteo/': weather } })
const b = await createRequire('/opt/node22/lib/node_modules/')('playwright')[browser].launch(), p = await b.newPage()
const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'warning' && errors.push(m.text()))
await p.goto(`${origin}/out/${name}/?none`)
const r = await p.evaluate(async ({ steps, seed }) => {
  const host = await import(new URL('host.js', location.href).href); await host.ready()
  const root = document.getElementById('app'), marks = ['data-click', 'data-input', 'data-close', 'data-hold', 'data-submit']
  const names = e => [...e.attributes].filter(a => !['tabindex', 'open'].includes(a.name)).map(a => a.name + '=' + (marks.includes(a.name) ? '' : a.value)).sort().join('|')
  const differ = (x, y, at) => {
    if (x.nodeName !== y.nodeName) return `${at}: ${x.nodeName} for ${y.nodeName}`
    if (x.nodeType === 3) return x.data === y.data ? null : `${at}: "${x.data}" for "${y.data}"`
    if (names(x) !== names(y)) return `${at}: ${names(x)} FOR ${names(y)}`
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(x.nodeName) && x.value !== y.value) return `${at}: value "${x.value}" for "${y.value}"`
    const a = [...x.childNodes].filter(n => n.nodeType !== 3 || n.data), c = [...y.childNodes].filter(n => n.nodeType !== 3 || n.data)
    if (a.length !== c.length) return `${at}: ${a.length} children for ${c.length}`
    for (let i = 0; i < a.length; i++) { const d = differ(a[i], c[i], `${at}/${a[i].dataset?.key ?? a[i].nodeName}`); if (d) return d }
    return null
  }
  let z = seed * 2654435761 >>> 0
  const dice = n => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor(z / 4294967296 * n) }
  const compare = () => { const w = document.createElement('div'); w.id = 'app'; w.innerHTML = host.whole(); w.querySelectorAll('input').forEach(i => i.value = i.defaultValue); const have = root.dataset.redrawn; delete root.dataset.redrawn; const d = differ(root, w, ''); if (have) root.dataset.redrawn = have; return d }
  const out = { steps: 0, kinds: {}, problem: null }
  for (let i = 0; i < steps; i++) {
    await new Promise(r => setTimeout(r, dice(6) ? 0 : 30))
    const d = compare(); if (d) { out.problem = `step ${i} after ${out.last}: ${d}`; break }
    if (!root.querySelector('[data-click]:enabled, [data-input]:enabled')) { await new Promise(r => setTimeout(r, 200)); const a = [...root.querySelectorAll('a[href^="/"]')]; if (!a.length) { out.stopped = i; break } a[dice(a.length)].click(); continue }
    if (!dice(12)) { const a = [...root.querySelectorAll('a[href^="/"]')]; if (a.length) { a[dice(a.length)].click(); await 0; continue } }
    const all = [...root.querySelectorAll('[data-click]:enabled, [data-input]:enabled')], e = all[dice(all.length)]
    out.last = e.dataset.key
    if (e.dataset.input !== undefined) {
      const t = e.localName === 'select' ? e.options[dice(e.options.length)].value : e.type === 'date' ? `2027-0${1 + dice(3)}-${10 + dice(18)}` : ['', '8', '84.50', 'Ada', 'x<&>"', '12,000'][dice(6)]
      e.value = t; e.dispatchEvent(new InputEvent('input', { bubbles: true }))
    } else e.click()
    out.kinds[e.dataset.key.replace(/[-\d].*/, '')] = (out.kinds[e.dataset.key.replace(/[-\d].*/, '')] ?? 0) + 1
    out.steps++
  }
  out.redrawn = root.dataset.redrawn ?? 0
  return out
}, { steps: +steps, seed: +seed })
console.log(name, 'seed', seed, JSON.stringify(r), [...new Set(errors)].slice(0, 3).join(' | '))
process.exit(r.problem || errors.length ? 1 : 0)
