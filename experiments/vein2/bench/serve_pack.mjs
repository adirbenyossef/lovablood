// Serves packed apps as a published app's server would: /pack-APP/ as made by pack.mjs, and with ?data drawn for this visit with the answers in it.
// /today-APP/ is today's Vein as it is sent today, and /todaybr-APP/ the same files made small and packed with Brotli.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { brotliCompressSync, constants } from 'node:zlib'
import { join, extname } from 'node:path'
import { here, drawn } from './server.mjs'
import { page, small } from '../pack.mjs'
import { answers } from './answers.mjs'
import { weather } from './weather.mjs'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json' }
const br = (b, q = 11) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: q } })
export async function servePack({ gone = () => false, onResult = () => {}, inject = '' } = {}) {
  const asked = [], kept = new Map(), once = async (k, f) => { if (!kept.has(k)) kept.set(k, await f()); return kept.get(k) }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), [, app, file = ''] = url.pathname.split('/')
    const send = (code, type, body, more = {}) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'", ...more }); res.end(body) }
    if (url.pathname === '/result') { let b = ''; for await (const c of req) b += c; onResult(JSON.parse(b)); return send(200, 'text/plain', 'ok') }
    if (url.pathname === '/inject.js') return send(200, TYPES['.js'], inject)
    if (url.pathname.includes('/meteo/')) { asked.push('meteo'); return url.searchParams.has('x') ? send(503, 'text/plain', '') : weather(req, res, url, send) }
    asked.push(url.pathname)
    if (gone(url.pathname)) return send(404, 'text/plain', '')
    const today = app.match(/^(today|todaybr)-(\w+)$/)
    if (today) {
      const dir = join(here, 'out', today[2] + '-now'), pack = today[1] === 'todaybr', more = pack ? { 'content-encoding': 'br', vary: 'accept-encoding' } : {}
      if (file) { const b = await once(app + file, async () => { const raw = file === 'host.js' && pack ? Buffer.from(await small(join(dir, file))) : await readFile(join(dir, file)); return pack ? br(raw) : raw }); return send(200, TYPES[extname(file)], b, { ...more, 'cache-control': 'max-age=3600' }) }
      const html = await once(app, async () => `<!doctype html><html lang="en" data-title="x"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title><link rel="stylesheet" href="style.css"></head><body><div id="app">${await drawn(dir)}</div><script type="module" src="host.js"></script><!--bench--></body></html>`)
      return send(200, TYPES['.html'], pack ? br(Buffer.from(html), 5) : html, more)
    }
    const dir = join(here, 'out', app)
    if (!file) {
      let html = await readFile(join(dir, 'index.html'), 'utf8').catch(() => null)
      if (html === null) return send(404, 'text/plain', '')
      if (url.searchParams.has('data')) {
        const { names } = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'))
        // A page with answers in it belongs to one visit, so it is never kept for another one.
        html = await page({ wasm: await once(app + 'wasm', () => readFile(join(dir, names['app.wasm']))), names, title: 'x', answers: answers({ zone: url.searchParams.get('zone') ?? undefined, fail: url.searchParams.has('fail') }) })
      }
      if (url.searchParams.has('inject')) html = html.replace('<!--bench-->', '<script defer src="/inject.js"></script>')
      return send(200, TYPES['.html'], br(Buffer.from(html), 5), { 'content-encoding': 'br' })
    }
    const packed = /\bbr\b/.test(req.headers['accept-encoding'] ?? ''), b = await readFile(join(dir, file + (packed ? '.br' : ''))).catch(() => null)
    b ? send(200, TYPES[extname(file)], b, { 'cache-control': 'public, max-age=31536000, immutable', vary: 'accept-encoding', ...(packed ? { 'content-encoding': 'br' } : {}) }) : send(404, 'text/plain', '')
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return { server, asked, origin: `http://127.0.0.1:${server.address().port}` }
}
