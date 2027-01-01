// node state.mjs: how many bytes it takes to put the Sun app's loaded state into the page: the answers that led to it, or the whole model.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { here } from './server.mjs'
import { play } from './play.mjs'
import { answers } from './answers.mjs'
const show = (what, s) => console.log(`${what.padEnd(34)} ${String(Buffer.byteLength(s)).padStart(8)} ${String(gzipSync(s, { level: 9 }).length).padStart(8)} ${String(brotliCompressSync(s).length).padStart(8)}`)
const t = performance.now(), r = await play(await readFile(join(here, 'out/sun-compiled-model/app.wasm')), { answers: answers() })
console.log(`played ${r.log.length} answers in ${(performance.now() - t).toFixed(0)} ms, left: ${r.left.map(c => c.op).join(' ') || 'nothing'}`)
show('page as HTML', r.html); show('answers', JSON.stringify(r.log)); show('model as JSON', r.model)
