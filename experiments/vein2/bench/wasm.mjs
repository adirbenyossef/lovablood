// node wasm.mjs NAME...: the WebAssembly half alone, in V8 without a page: one event on 10,000 rows, and the memory it holds.
import { readFileSync } from 'node:fs'
import { here } from './server.mjs'
const med = a => a.sort((x, y) => x - y)[a.length >> 1]
for (const name of process.argv.slice(2)) {
  const w = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(`${here}/out/${name}/app.wasm`)), {}).exports; w.__wasm_call_ctors?.()
  const s = w.vein_open(), room = 1 << 23, p = w.blood_alloc(room, 16) >>> 0, enc = new TextEncoder(), tape = !!w.vein_call
  const order = ['fill', 'insert', 'reverse', 'swap', 'cell', 'clear']
  let ids = null
  const event = (kind, k, text = '') => {
    const t = enc.encode(text), q = w.blood_alloc(t.length || 1, 16) >>> 0; new Uint8Array(w.memory.buffer, q, t.length).set(t)
    const a = performance.now(); let n
    if (tape) n = w.vein_call(s, kind, BigInt(k), 0n, q, t.length, p, room) >>> 0
    else { w.vein_event(s, kind, BigInt(k), 0n, q, t.length); n = w.vein_html(s, p, room) >>> 0; w.vein_cmds(s, p, 64) }
    return [performance.now() - a, n]
  }
  // main, h1, div.bar come before the buttons, whose numbers are their places; the field is message field 0, or number 10.
  const at = k => tape ? 4 + order.indexOf(k) : order.indexOf(k)
  if (tape) event(255, 0)
  const run = (k, n) => { const x = []; let bytes; for (let i = 0; i < n; i++) { const [t, b] = event(0, at(k)); x.push(t); bytes = b } return `${k} ${med(x).toFixed(2)} ms (${bytes} bytes)` }
  const out = [run('fill', 5), run('cell', 25), run('insert', 15), run('swap', 15), run('reverse', 15)]
  const f = []; for (let i = 0; i < 10; i++) { f.push(event(1, tape ? 10 : 0, 'Ada')[0]); event(1, tape ? 10 : 0, '') }
  console.log(name.padEnd(16), out.join(', '), `, filter ${med(f).toFixed(2)} ms, memory ${(w.memory.buffer.byteLength / 1e6).toFixed(1)} MB`)
}
