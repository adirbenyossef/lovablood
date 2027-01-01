// node load.mjs TIMES: what a visit costs over a slow line, in Chromium: today's app as it is sent, the same files packed, and the resuming page.
// The line is 1.6 Mbit/s with 150 ms there and back, and the processor four times slower: Lighthouse's picture of a phone. No phone was used.
import { createRequire } from 'node:module'
import { servePack } from './serve_pack.mjs'
const times = +(process.argv[2] ?? 7), { origin } = await servePack(), b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch()
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], n = x => Math.round(x), worst = a => Math.max(...a)
const press = { tip: ['more', () => document.querySelector('[data-key=count]')?.textContent === '3 people'], sun: ['warmer', was => document.querySelector('[data-key=want]')?.textContent !== was], static: null }
const visit = async (c, path, app, wait, shaped) => {
  const p = await c.newPage(), s = await c.newCDPSession(p); let bytes = 0
  await s.send('Network.enable'); s.on('Network.loadingFinished', e => bytes += e.encodedDataLength)
  if (shaped) { await s.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 }) }
  await p.addInitScript(() => { const look = () => { if (document.querySelector('[data-key=temp-chart] svg')) window.__chart = performance.now(); else setTimeout(look, 10) }; look() })
  await p.goto(origin + path, { waitUntil: 'commit' })
  await p.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length)
  if (app === 'sun') await p.waitForFunction(() => window.__chart, null, { timeout: 60000 })
  if (wait) await p.waitForTimeout(wait)
  const before = bytes, r = { paint: await p.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime), chart: await p.evaluate(() => window.__chart ?? 0), bytes: before }
  if (press[app]) {
    const [key, done] = press[app]
    r.first = await p.evaluate(([key, done]) => new Promise(ok => { const f = eval(done), was = document.querySelector('[data-key=want]')?.textContent, t = performance.now(), e = document.querySelector(`[data-key=${key}]`); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); e.click(); const look = () => f(was) ? requestAnimationFrame(() => ok(performance.now() - t)) : performance.now() - t > 9000 ? ok(null) : setTimeout(look, 2); look() }), [key, done.toString()])
    await p.waitForTimeout(50); r.all = bytes
  }
  await p.close(); return r
}
for (const shaped of process.env.SHAPE ? [process.env.SHAPE === 'slow'] : [true, false]) {
  console.log(`\n${shaped ? 'Slow line, processor 4 times slower' : 'This machine, no limits'}\n| page | KB before a press | KB with it | first paint | charts there | press at once answers after (median, worst) | press 3 s later | next visit, press at once |\n|---|---:|---:|---:|---:|---:|---:|---:|`)
  for (const [app, path] of [['static', '/pack-static/'], ['tip', '/today-tip/'], ['tip', '/todaybr-tip/'], ['tip', '/pack-tip/'], ['sun', '/today-sun/'], ['sun', '/todaybr-sun/'], ['sun', '/pack-sun/'], ['sun', '/pack-sun/?data']].filter(([a]) => !process.env.ONLY || process.env.ONLY.split(',').includes(a))) {
    const a = [], l = [], w = []
    for (let i = 0; i < times; i++) { let c = await b.newContext(); a.push(await visit(c, path, app, 0, shaped)); w.push(await visit(c, path, app, 0, shaped)); await c.close(); if (press[app] && shaped) { c = await b.newContext(); l.push(await visit(c, path, app, 3000, shaped)); await c.close() } }
    const lost = x => x.filter(r => r.first === null).length, said = x => { const g = x.map(r => r.first).filter(v => v !== null), n_ = lost(x); return (g.length ? n(med(g)) + ', ' + n(worst(g)) : '') + (n_ ? ` (lost ${n_} of ${x.length})` : '') }, k = (x, f) => med(x.map(r => r[f] ?? 0))
    console.log(`| ${path} | ${(k(l.length ? l : a, 'bytes') / 1000).toFixed(1)} | ${(k(a, 'all') / 1000).toFixed(1)} | ${n(k(a, 'paint'))} | ${app === 'sun' ? n(k(a, 'chart')) : ''} | ${press[app] ? said(a) : ''} | ${l.length ? said(l) : ''} | ${press[app] ? said(w) : ''} |`)
  }
}
process.exit(0)
