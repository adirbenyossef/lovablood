// Runs an app's own module outside of a browser, as the server does: `start`, and then the answers to what it asked for.
// `answers(command)` gives `[status, text]`, or nothing for what only the browser can answer.
export async function play(bytes, { answers, now } = {}) {
  const w = (await WebAssembly.instantiate(bytes, {})).instance.exports, dec = new TextDecoder(), enc = new TextEncoder()
  w.__wasm_call_ctors?.()
  const s = w.vein_open(), log = [], left = []
  let room = 1 << 22, desk = w.blood_alloc(room, 16) >>> 0
  const call = (kind, id = 0, status = 0, text = '') => {
    const b = enc.encode(text), p = b.length ? w.blood_alloc(b.length, 16) >>> 0 : 0
    if (p) new Uint8Array(w.memory.buffer, p, b.length).set(b)
    const n = w.vein_call(s, kind, BigInt(id), BigInt(status), p, b.length, desk, room) >>> 0
    if (p) w.blood_free(p, b.length)
    if (n > room) throw new Error('too long an answer')
    const h = new Uint32Array(w.memory.buffer, desk, 4)
    return h[3] ? JSON.parse(dec.decode(new Uint8Array(w.memory.buffer, desk + 16 + h[1] + h[2], h[3]))) : []
  }
  const todo = call(255)
  while (todo.length) {
    const c = todo.shift(), a = answers ? await answers(c) : null
    if (!a) { left.push(c); continue }
    log.push([c.op, c.id, ...a, ...(c.op === 'load' ? [c.a] : [])]); todo.push(...call(2, c.id, ...a))
  }
  const text = f => { const n = f(s, desk, room) >>> 0; return dec.decode(new Uint8Array(w.memory.buffer, desk, n)) }
  return { html: text(w.vein_html), log, left, now, model: w.vein_model ? text(w.vein_model) : '' }
}
