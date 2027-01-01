// node pack.mjs APP-RUNTIME [--data] : makes one folder, out/pack-APP, that is the whole published app: the page as the server drew it, what it
// needs to go on from there, and a manifest that says which files belong together. Every file is named after its content and packed with Brotli.
//
// A page that nobody can press and that asks for nothing gets no script at all. --data also answers the commands of `start`, as a server
// can for each visit, and puts the answers into the page, so that the browser goes on from there without asking again.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { here } from './bench/server.mjs'
import { play } from './bench/play.mjs'

const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10)
const packed = b => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } })
export const small = async file => {
  const { rolldown } = await import(createRequire('/tmp/rivals/').resolve('rolldown'))
  const b = await rolldown({ input: file, external: () => true, logLevel: 'silent' })
  return (await b.generate({ format: 'es', minify: true })).output[0].code
}
/// What needs the browser's side of Vein. Links work without it.
const LIVE = /\sdata-(click|input|submit|close|hold|files|voice|feel|divide|tip|tips)[=\s>]/
const safe = text => text.replace(/</g, '\\u003c')

export async function page({ wasm, names, answers, title = 'x', now }) {
  const p = await play(wasm, { answers, now }), live = LIVE.test(p.html) || p.left.some(c => c.op !== 'pages')
  // `load` asks the browser what it kept. Nothing was kept on a first visit, and then nobody has to wait for the answer.
  const wants = p.left.filter(c => c.op !== 'pages'), kept = [...wants.filter(c => c.op === 'load').map(c => c.a), ...p.log.filter(a => a[0] === 'load').map(a => a[4])], 
    // What comes after that answer may still need the browser at once, such as data to fetch.
    after = wants.some(c => c.op === 'load') ? (await play(wasm, { answers: c => c.op === 'load' ? [200, ''] : null, now })).left : wants, soon = after.some(c => c.op !== 'pages' && c.op !== 'load')
  const attrs = (soon ? ' data-now' : '') + (kept.length ? ` data-kept='${safe(JSON.stringify(kept)).replace(/'/g, '&#39;')}'` : '')
  const log = p.log.length ? `<script type="application/json" id="vein-log">${safe(JSON.stringify({ build: names.build, now: p.now, log: p.log }))}</script>` : ''
  return `<!doctype html><html lang="en" data-title="${title}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="${names['style.css']}">${live ? `<script defer src="${names['boot.js']}"></script>` : ''}</head><body><div id="app"${live ? attrs : ''}>${p.html}</div>${live ? log : ''}<!--bench--></body></html>`
}

if (process.argv[1]?.endsWith('pack.mjs')) {
  const name = process.argv[2], from = join(here, 'out', name), to = join(here, 'out', 'pack-' + name.replace(/-compiled(-z)?$/, '$1')), names = {}, files = []
  await rm(to, { recursive: true, force: true }); await mkdir(to, { recursive: true })
  const put = async (as, bytes) => {
    bytes = Buffer.from(bytes)
    const dot = as.lastIndexOf('.'), called = names[as] = `${as.slice(0, dot)}.${hash(bytes)}${as.slice(dot)}`, br = packed(bytes)
    await writeFile(join(to, called), bytes); await writeFile(join(to, called + '.br'), br)
    files.push({ file: called, raw: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length, brotli: br.length })
  }
  const wasm = await readFile(join(from, 'app.wasm'))
  await put('app.wasm', wasm); await put('style.css', await readFile(join(from, 'style.css')))
  await put('host.js', (await small(join(from, 'host.js'))).replaceAll('app.wasm', names['app.wasm']))
  await put('boot.js', (await small(join(from, 'boot.js'))).replaceAll('host.js', names['host.js']))
  names.build = hash(JSON.stringify(names))
  const html = await page({ wasm, names, title: name })
  await writeFile(join(to, 'index.html'), html); await writeFile(join(to, 'index.html.br'), packed(Buffer.from(html)))
  const used = f => html.includes(f) || /app|host/.test(f) && html.includes('boot.')
  const manifest = { format: 1, build: names.build, static: !html.includes('boot.'), names, files: files.filter(f => used(f.file)), page: { raw: html.length, gzip: gzipSync(html, { level: 9 }).length, brotli: packed(Buffer.from(html)).length } }
  await writeFile(join(to, 'manifest.json'), JSON.stringify(manifest, null, 1))
  console.log(`${to.split('/').at(-1)}: ${manifest.static ? 'static, no script' : 'build ' + names.build}`)
  for (const f of [{ file: 'index.html', ...manifest.page }, ...manifest.files]) console.log(`  ${f.file.padEnd(28)} ${String(f.raw).padStart(8)} ${String(f.gzip).padStart(8)} ${String(f.brotli).padStart(8)}`)
}
