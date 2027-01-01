// Serves out/NAME/ as a page that the server drew, and takes results. Cross-origin isolation gives the page a fine clock.
import { createServer } from 'node:http'
import { readFile, access } from 'node:fs/promises'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
export const here = join(dirname(fileURLToPath(import.meta.url)), '..')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json' }
const iso = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cache-control': 'no-store' }

// What a server would draw, from the same module that runs in the browser.
export async function drawn(dir) {
  const bytes = await readFile(join(dir, 'app.wasm')).catch(() => null)
  if (!bytes) return ''
  const w = (await WebAssembly.instantiate(bytes, {})).instance.exports
  if (!w.vein_open) return ''
  w.__wasm_call_ctors?.()
  const s = w.vein_open(), size = 1 << 24, p = w.blood_alloc(size, 16) >>> 0
  // First the call: it can make the memory grow, and then the old view of it is gone.
  const n = w.vein_html(s, p, size) >>> 0
  return new TextDecoder().decode(new Uint8Array(w.memory.buffer, p, n))
}

export async function serve({ routes = {}, onResult = () => {}, port = 0 } = {}) {
  const ssr = new Map()
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), path = url.pathname
    const send = (code, type, body) => { res.writeHead(code, { ...iso, ...(process.env.CACHE ? { 'cache-control': 'max-age=3600' } : {}), 'content-type': type }); res.end(body) }
    if (path === '/result') { let b = ''; for await (const c of req) b += c; onResult(JSON.parse(b)); return send(200, 'text/plain', 'ok') }
    for (const r in routes) if (path.includes(r)) return routes[r](req, res, url, send)
    const m = path.match(/^\/(out\/[\w.-]+)\/$/)
    if (m) {
      const dir = join(here, m[1]), own = await readFile(join(dir, 'index.html'), 'utf8').catch(() => null)
      const tail = url.searchParams.has('check') ? '<script type="module" src="/check.mjs"></script>' : url.searchParams.has('none') ? '' : url.searchParams.has('bare') ? '<script type="module">await (window.__boot ? window.__boot() : import(new URL("host.js", location.href).href).then(h => h.ready?.())); globalThis.__ready = performance.now()</script>' : '<script type="module" src="/bench/page.mjs"></script>'
      if (own) return send(200, TYPES['.html'], own.replace('<!--bench-->', tail))
      if (!ssr.has(dir)) ssr.set(dir, await drawn(dir))
      return send(200, TYPES['.html'], `<!doctype html><html lang="en" data-title="x"><head><meta charset="utf-8"><link rel="stylesheet" href="style.css"></head><body><div id="app">${ssr.get(dir)}</div>${tail}</body></html>`)
    }
    const body = await readFile(join(here, path)).catch(() => null)
    send(body ? 200 : 404, TYPES[extname(path)] ?? 'application/octet-stream', body ?? '')
  })
  await new Promise(done => server.listen(port, '127.0.0.1', done))
  return { server, origin: `http://127.0.0.1:${server.address().port}` }
}
