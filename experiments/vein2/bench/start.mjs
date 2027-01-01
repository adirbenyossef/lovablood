// node start.mjs TIMES DIR... : from the start of the navigation to a page that answers, in Chromium. Cold is a new profile each time, warm the next visit with its cache.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
import { weather } from './weather.mjs'
process.env.CACHE = '1'
const [times, ...dirs] = process.argv.slice(2), { origin } = await serve({ routes: { '/meteo/': weather } })
const b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch()
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1].toFixed(0), worst = a => Math.max(...a).toFixed(0)
console.log('| app | cold, median / worst ms | warm | cold, CPU 4x slower | first paint, cold |\n|---|---:|---:|---:|---:|')
const visit = async (c, dir, slow) => {
  const p = await c.newPage(); if (slow) { const s = await c.newCDPSession(p); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 }) }
  await p.goto(`${origin}/out/${dir}/?bare&start`); await p.waitForFunction(() => globalThis.__ready)
  const r = await p.evaluate(() => [globalThis.__ready, performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0]); await p.close(); return r
}
const all = Object.fromEntries(dirs.map(d => [d, { cold: [], warm: [], slow: [], paint: [] }]))
for (let i = 0; i < +times; i++) for (const d of dirs) {
  let c = await b.newContext(); const x = await visit(c, d); all[d].cold.push(x[0]); all[d].paint.push(x[1]); await visit(c, d); all[d].warm.push((await visit(c, d))[0]); await c.close()
  c = await b.newContext(); all[d].slow.push((await visit(c, d, true))[0]); await c.close()
}
for (const d of dirs) { const a = all[d]; console.log(`| ${d} | ${med(a.cold)} / ${worst(a.cold)} | ${med(a.warm)} / ${worst(a.warm)} | ${med(a.slow)} / ${worst(a.slow)} | ${med(a.paint)} |`) }
process.exit(0)
