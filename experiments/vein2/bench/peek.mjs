// node peek.mjs NAME : opens one page without the workload and prints what goes wrong.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
import { weather } from './weather.mjs'
const { origin } = await serve({ routes: { '/meteo/': weather } })
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright')
const b = await chromium.launch(), p = await b.newPage()
p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('error:', e.message)); p.on('requestfailed', r => console.log('failed:', r.url()))
p.on('response', r => r.status() >= 400 && console.log(r.status(), r.url()))
await p.goto(`${origin}/out/${process.argv[2]}/?bare`); await p.waitForTimeout(2500)
for (const k of process.argv.slice(3)) { await p.click(`[data-key="${k}"]`, { timeout: 3000 }).catch(e => console.log(k, e.message.slice(0, 200))); await p.waitForTimeout(1200) }
console.log((await p.evaluate(() => document.body.innerText)).slice(0, 700), await p.evaluate(() => document.querySelectorAll('.orders tr').length))
process.exit(0)
