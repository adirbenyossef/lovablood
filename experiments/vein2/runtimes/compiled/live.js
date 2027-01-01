
// Only in a preview: takes over an edit without a new page. Appended to host.js by bench/live.mjs, and never published.
//
// What happened so far is kept in this page's memory, and the new version of the app hears all of it again. Blood has no
// hidden state, so it ends up where the old one was. Answers are found by what was asked, and nothing is asked or saved twice.
const heard = [], asks = new Map(), question_ = c => JSON.stringify([c.op, c.a, c.b, c.c])
{
  const tell = send, go = run
  send = (kind, at, status = 0, text = '') => { if (wasm && !dead) heard.push(kind < 2 ? [kind, way(at), status, text] : kind === 2 ? [2, asks.get(at), status, text] : [kind, at, status, text]); tell(kind, at, status, text) }
  run = c => { asks.set(c.id, question_(c)); return go(c) }
}
/// New words, before the new version is built. A build that comes later says the same.
export function words(list) {
  let n = 0
  for (const [key, was, now] of list) for (const e of root.querySelectorAll(`[data-key="${CSS.escape(key)}"]`)) if (e.textContent === was) { e.textContent = now; n++ }
  return n
}
export async function swap(url) {
  const t = performance.now(), { instance } = await WebAssembly.instantiateStreaming(fetch(url), {}), t1 = performance.now()
  wasm = instance.exports; wasm.__wasm_call_ctors?.(); session = wasm.vein_open(); desk = wasm.blood_alloc(room, 16) >>> 0
  const open = new Map(), take = all => { for (const c of all) { const k = question_(c); asks.set(c.id, k); open.set(k, [...(open.get(k) ?? []), c]) } }
  take(commands(call(255)))
  for (const [kind, at, status, text] of heard) {
    if (kind === 2) { const c = open.get(at)?.shift(); if (c) take(commands(call(2, c.id, status, text))) }
    else take(commands(kind < 2 ? call(kind, 0, status, at, text) : call(kind, at, status, text)))
  }
  // What the new version asks and the old one never did. Only questions: an edit must not save, send or buy again.
  const fresh = [...open.values()].flat().filter(c => ['load', 'now', 'zone', 'random', 'after'].includes(c.op) || c.op === 'fetch' && c.a === 'GET')
  const t2 = performance.now(), had = document.activeElement
  redraw(); settle(had); divideAll(); retip(); lists()
  const t3 = performance.now()
  fresh.forEach(run)
  return { load: t1 - t, replay: t2 - t1, draw: t3 - t2, events: heard.length }
}
