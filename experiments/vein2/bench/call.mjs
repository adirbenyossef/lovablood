// node call.mjs DIR: time inside WebAssembly only, for each operation on the table, median of 9. V8 in Node, no page.
import { readFileSync } from 'node:fs'
const w = (await WebAssembly.instantiate(readFileSync(`${process.argv[2]}/app.wasm`), {})).instance.exports
w.__wasm_call_ctors?.()
const s = w.vein_open(), room = 1 << 24, out = w.blood_alloc(room, 16) >>> 0
const call = (kind, way, text = '') => { const a = Buffer.from(way.join('\x1f')), b = Buffer.from(text), p = w.blood_alloc(a.length + b.length + 1, 16) >>> 0; Buffer.from(w.memory.buffer, p).set(Buffer.concat([a, b])); const t = performance.now(); const n = w.vein_call(s, kind, BigInt(a.length), 0n, p, a.length + b.length, out, room); const d = performance.now() - t; w.blood_free(p, a.length + b.length + 1); return [d, n >>> 0, String.fromCharCode(...new Uint8Array(w.memory.buffer, out, 4))] }
const bar = k => ['page', 'bar', k], row = id => ['page', 'orders', 'body', String(id), 'act', 'drop'], all = {}
for (let i = 0; i < 12; i++) for (const [name, way, text] of [['fill', bar('fill')], ['cell', bar('cell')], ['insert', bar('insert')], ['delete', row(10000)], ['swap', bar('swap')], ['reverse', bar('reverse')], ['filter', bar('find'), 'Ada'], ['unfilter', bar('find'), ''], ['clear', bar('clear')]]) { const r = call(text === undefined ? 0 : 1, way, text); if (i > 2) (all[name] ??= []).push(r) }
for (const k in all) { const t = all[k].map(r => r[0]).sort((a, b) => a - b); console.log(k.padEnd(9), t[4].toFixed(2).padStart(8), 'ms', all[k][0][1], 'bytes', all[k][0][2]) }
