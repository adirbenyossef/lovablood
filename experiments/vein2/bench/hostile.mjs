// node hostile.mjs NAME TRIES: damages the numbers that Blood hands over, one random byte to eight of them, and looks at what the page lets happen.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
const [name = 'tape', tries = 150] = process.argv.slice(2), { origin } = await serve()
const b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch(), p = await b.newPage()
let errors = []; p.on('pageerror', e => errors.push(e.message))
await p.addInitScript(() => {
  const real = WebAssembly.instantiateStreaming, real2 = WebAssembly.instantiate
  const wrap = r => { const e = { ...r.instance.exports }, call = e.vein_call; let n = 0
    e.vein_call = (...a) => { const size = call(...a) >>> 0, out = a.at(-2) >>> 0
      if (++n > 2 && size <= a.at(-1)) { const d = new DataView(e.memory.buffer, out, 16), steps = d.getUint32(4, true); self.__hit = []
        for (let i = 0, k = 1 + Math.random() * 8; i < k; i++) { const at = Math.random() < .03 ? Math.floor(Math.random() * 16) : 16 + Math.floor(Math.random() * (size - 16)); if (size <= 16) break; new Uint8Array(e.memory.buffer, out + at, 1)[0] = Math.random() < .5 ? Math.random() * 256 : Math.random() * 10 } }
      return size }
    return { instance: { exports: e }, module: r.module } }
  WebAssembly.instantiateStreaming = async (...a) => wrap(await real.apply(WebAssembly, a)); WebAssembly.instantiate = async (...a) => wrap(await real2.apply(WebAssembly, a))
})
const sum = { tries: 0, stopped: 0, went: 0, hung: 0, outside: 0, scripts: 0, kinds: {} }
for (let i = 0; i < +tries; i++) {
  errors = []
  await p.goto(`${origin}/out/fuzz-${name}/?bare`); await p.waitForFunction(() => document.querySelector('[data-key=step]')); await p.waitForTimeout(30)
  const r = await Promise.race([p.evaluate(async () => {
    const outside = () => { const c = document.documentElement.cloneNode(true); c.querySelector('#app')?.replaceChildren(); return c.querySelector('#app') ? c.outerHTML.replace(/ data-(crashed|redrawn)="\w+"/g, '') : 'no app' }
    const a = outside()
    for (let k = 0; k < 4; k++) { document.querySelector('[data-key=step]')?.click(); await new Promise(r => setTimeout(r, 2)) }
    return { outside: outside() !== a, diff: outside() !== a ? outside() : '', redrawn: document.getElementById('app')?.dataset.redrawn ?? 0, scripts: document.querySelectorAll('#app script').length, crashed: document.body.dataset.crashed === 'true' }
  }), new Promise(r => setTimeout(() => r(null), 5000))])
  sum.tries++; if (r?.diff) sum.diff ??= r.diff.slice(0, 900); if (+r?.redrawn) sum.redrawn = (sum.redrawn ?? 0) + 1
  if (!r) { sum.hung++; break }
  if (r.outside) sum.outside++; sum.scripts += r.scripts; r.crashed ? sum.stopped++ : sum.went++
  for (const e of errors) { const k = e.replace(/\d+/g, 'N').slice(0, 60); sum.kinds[k] = (sum.kinds[k] ?? 0) + 1 }
}
console.log(JSON.stringify(sum, null, 1)); process.exit(0)
