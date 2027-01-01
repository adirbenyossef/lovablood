// node phases.mjs SUITE NAME ROUNDS: where the time of one update goes (needs a runtime with marks), what the browser did
// (Chromium's own counters), how many calls cross between JavaScript and WebAssembly, and how many changes the page saw.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
import { weather } from './weather.mjs'
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright')
const [suite, name, rounds = '3'] = process.argv.slice(2)
let got; const { origin } = await serve({ routes: { '/meteo/': weather }, onResult: r => got(r) })
const b = await chromium.launch({ args: ['--js-flags=--expose-gc'] })
async function page(extra, init) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), cdp = await p.context().newCDPSession(p)
  await cdp.send('Performance.enable'); if (init) await p.addInitScript(init)
  const done = new Promise(r => got = r), log = []
  await p.exposeFunction('__metrics', async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value])))
  await p.goto(`${origin}/out/${suite}-${name}/?suite=${suite}&name=${name}&rounds=${rounds}&noburst${extra}`)
  const r = await done; if (r.error) console.log(r.error)
  const x = await p.evaluate(() => globalThis.__x); await p.close(); return x
}
const phases = await page('', () => { const x = globalThis.__x = {}; let op, t0; window.__op = (n, i) => { const t = globalThis.__t; if (!t) return; if (n) { op = n; for (const k in t) t[k] = 0; on = i >= 0 } else if (on) { const o = x[op] ??= { n: 0 }; o.n++; for (const k in t) o[k] = (o[k] ?? 0) + t[k] } }; let on })
for (const o in phases) { const { n, ...r } = phases[o]; console.log(o.padEnd(9), Object.entries(r).map(([k, v]) => `${k} ${(v / n).toFixed(1)}`).join(' | ')) }
const counts = await page('&warm=1', () => {
  const x = globalThis.__x = {}; let op = null, on = false
  const real = WebAssembly.instantiateStreaming, wrap = r => { const e = {}; for (const k in r.instance.exports) { const f = r.instance.exports[k]; e[k] = typeof f === 'function' ? (...a) => { if (on) { x[op].calls++ } return f(...a) } : f } return { module: r.module, instance: { exports: e } } }
  WebAssembly.instantiateStreaming = async (...a) => wrap(await real.apply(WebAssembly, a))
  const inst = WebAssembly.instantiate; WebAssembly.instantiate = async (...a) => { const r = await inst.apply(WebAssembly, a); return r.instance ? wrap(r) : wrap({ instance: r }).instance }
  const dec = TextDecoder.prototype.decode; TextDecoder.prototype.decode = function (b) { if (on && b) x[op].decoded += b.byteLength; return dec.call(this, b) }
  addEventListener('DOMContentLoaded', () => {})
  const obs = new MutationObserver(l => { if (op) for (const m of l) { x[op].mutations++; x[op][m.type] = (x[op][m.type] ?? 0) + 1 } })
  window.__op = (n, i) => { if (n) { op = n; x[op] = { calls: 0, decoded: 0, mutations: 0 }; obs.observe(document.getElementById('app') ?? document.body, { childList: true, subtree: true, attributes: true, characterData: true }); on = true } else { on = false; for (const m of obs.takeRecords()) { x[op].mutations++; x[op][m.type] = (x[op][m.type] ?? 0) + 1 } obs.disconnect() } }
})
for (const o in counts) console.log(o.padEnd(9), JSON.stringify(counts[o]))
await b.close(); process.exit(0)
