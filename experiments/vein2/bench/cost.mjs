// node cost.mjs SUITE ROUNDS NAME...: what the whole workload costs the main thread, and what stays in memory, from Chromium's own counters and trace.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
import { weather } from './weather.mjs'
const [suite, rounds, ...names] = process.argv.slice(2); let got
const { origin } = await serve({ routes: { '/meteo/': weather }, onResult: r => got(r) })
console.log('| ms for each round | main thread | script | style | layout | garbage collection | collections | garbage made, MB | JS heap after, MB | WebAssembly memory, MB |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const name of names) {
  const b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), cdp = await p.context().newCDPSession(p)
  await p.addInitScript(() => { for (const k of ['instantiate', 'instantiateStreaming']) { const f = WebAssembly[k]; WebAssembly[k] = async (...a) => { const r = await f.apply(WebAssembly, a); globalThis.__mem ??= (r.instance ?? r).exports.memory; return r } } })
  const events = []; cdp.on('Tracing.dataCollected', e => events.push(...e.value))
  await cdp.send('Performance.enable'); await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.gc'] } })
  const done = new Promise(r => got = r); await p.goto(`${origin}/out/${suite}-${name}/?suite=${suite}&name=${name}&rounds=${rounds}&warm=0&noburst`)
  const r = await done; if (r.error) console.log(name, r.error)
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]))
  const end = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await end
  const gc = events.filter(e => e.ph === 'X' && (e.name === 'MinorGC' || e.name === 'MajorGC')), made = gc.reduce((n, e) => n + Math.max(0, (e.args.usedHeapSizeBefore ?? 0) - (e.args.usedHeapSizeAfter ?? 0)), 0)
  await cdp.send('HeapProfiler.collectGarbage'); const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize, wasm = await p.evaluate(() => globalThis.__mem?.buffer.byteLength ?? 0)
  const f = s => (s * 1000 / rounds).toFixed(0)
  console.log(`| ${name} | ${f(m.TaskDuration)} | ${f(m.ScriptDuration)} | ${f(m.RecalcStyleDuration)} | ${f(m.LayoutDuration)} | ${(gc.reduce((n, e) => n + e.dur, 0) / 1000 / rounds).toFixed(1)} | ${(gc.length / rounds).toFixed(1)} | ${(made / 1e6 / rounds).toFixed(1)} | ${(heap / 1e6).toFixed(1)} | ${(wasm / 1e6).toFixed(1)} |`)
  await b.close()
}
process.exit(0)
