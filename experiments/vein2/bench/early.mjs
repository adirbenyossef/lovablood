// node early.mjs NAME...: types into Tip Splitter while its module is still on the way, and looks at what is left of it.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
const { origin } = await serve(), b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch()
for (const name of process.argv.slice(2)) {
  const p = await b.newPage(); await p.route('**/app.wasm', async r => { await new Promise(f => setTimeout(f, 800)); await r.continue() })
  await p.goto(`${origin}/out/tip-${name}/?bare`, { waitUntil: 'commit' }); await p.locator('[data-key=bill]').fill('84.50'); await p.waitForFunction(() => globalThis.__ready); await p.waitForTimeout(100)
  console.log(name, JSON.stringify(await p.evaluate(() => ({ field: document.querySelector('[data-key=bill]').value, each: document.querySelector('[data-key=each]')?.textContent })))); await p.close()
}
process.exit(0)
