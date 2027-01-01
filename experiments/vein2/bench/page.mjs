// Runs in the page, in every browser: one workload, many times. The server gets the samples.
const q = new URLSearchParams(location.search), rounds = +(q.get('rounds') ?? 15), warm = +(q.get('warm') ?? 3)
const key = k => document.querySelector(`[data-key="${k}"]`), rows = () => document.querySelectorAll('.orders tr, .orders .row')
const post = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) })
const painted = async () => { await new Promise(requestAnimationFrame); await post() }
const click = k => key(k).click()
const type = (k, text) => { const n = key(k); n.focus(); n.value = text; n.dispatchEvent(new InputEvent('input', { bubbles: true })) }
const check = (ok, what) => { if (!ok) throw new Error('wrong page after ' + what) }
const N = 10000, cell = (r, c) => (rows()[r].cells ?? rows()[r].children)[c].textContent
// What each operation does, and how the page has to look afterwards.
const suites = {
  table: {
    before: async () => {},
    ops: [
      ['fill', () => click('fill'), () => rows().length === N && cell(N - 1, 0) === '19999'],
      ['cell', () => click('cell'), () => cell(N / 2, 4) === String(1800 + (N / 2 % 5) * 450 + 1)],
      ['insert', () => click('insert'), () => rows().length === N + 1 && cell(0, 0) === '20000'],
      ['delete', () => rows()[1].querySelector('button').click(), () => rows().length === N && cell(1, 0) === '10001'],
      ['swap', () => click('swap'), () => cell(1, 0) === '19998' && cell(N - 2, 0) === '10001'],
      ['reverse', () => click('reverse'), () => cell(0, 0) === '19999' && cell(N - 1, 0) === '20000'],
      ['filter', () => type('find', 'Ada'), () => rows().length > 1000 && rows().length < 1500 && [...rows()].every(r => r.cells[1].textContent.includes('Ada'))],
      ['unfilter', () => type('find', ''), () => rows().length === N],
      ['clear', () => click('clear'), () => rows().length === 0],
    ],
  },
  // The same table with its 10,000 rows in the model and the first 50 on the page, as a list that draws only what is in sight.
  window: {
    before: async () => {},
    ops: [
      ['fill', () => click('fill'), () => rows().length === 50 && cell(49, 0) === '10049'],
      ['cell', () => click('cell'), () => cell(25, 4) === '1801'],
      ['insert', () => click('insert'), () => rows().length === 50 && cell(0, 0) === '20000'],
      ['delete', () => rows()[1].querySelector('button').click(), () => rows().length === 50 && cell(1, 0) === '10001'],
      ['swap', () => click('swap'), () => cell(40, 0) === '10001'],
      ['reverse', () => click('reverse'), () => cell(0, 0) === '19999'],
      ['filter', () => type('find', 'Ada'), () => rows().length === 50 && [...rows()].every(r => r.cells[1].textContent.includes('Ada'))],
      ['unfilter', () => type('find', ''), () => rows().length === 50],
      ['clear', () => click('clear'), () => rows().length === 0],
    ],
  },
  // The same 10,000 orders in `v.rows`.
  scroll: {
    before: async () => {},
    ops: [
      ['fill', () => click('fill'), () => rows().length === 40 && cell(39, 0) === '10039'],
      ['cell', () => click('cell'), () => cell(25, 4) === '1801'],
      ['insert', () => click('insert'), () => rows().length === 40 && cell(0, 0) === '20000'],
      ['delete', () => rows()[1].querySelector('button').click(), () => rows().length === 40 && cell(1, 0) === '10001'],
      ['swap', () => click('swap'), () => cell(1, 0) === '10040'],
      ['reverse', () => click('reverse'), () => cell(0, 0) === '19999'],
      ['filter', () => type('find', 'Ada'), () => rows().length === 40 && [...rows()].every(r => r.children[1].textContent.includes('Ada'))],
      ['unfilter', () => type('find', ''), () => rows().length === 40],
      ['clear', () => click('clear'), () => rows().length === 0],
    ],
  },
  tip: {
    before: async () => {},
    ops: [
      ['type', i => type('bill', '8' + i % 10 + '.5' + i % 10), i => key('each')?.textContent.startsWith('$')],
      ['toggle', i => click(i % 2 ? 'tip-15' : 'tip-25'), i => key(i % 2 ? 'tip-15' : 'tip-25').getAttribute('aria-pressed') === 'true'],
      ['more', () => click('more'), () => key('count').textContent === '3 people'],
      ['fewer', () => click('fewer'), () => key('count').textContent === '2 people'],
      ['invalid', () => type('bill', 'x'), () => !!key('wrong')],
    ],
  },
  sun: {
    before: async () => { for (let i = 0; i < 400 && !key('temp-chart')?.querySelector('svg'); i++) await new Promise(r => setTimeout(r, 25)); await new Promise(r => setTimeout(r, 300)) },
    ops: [
      ['warmer', () => click('warmer'), () => !!key('temp-chart')],
      ['cooler', () => click('cooler'), () => !!key('temp-chart')],
      ['open', i => document.querySelectorAll('[data-key=places] [data-key=open]')[i % 2 + 1].click(), () => !!key('place-name')],
      ['compare', i => document.querySelectorAll('[data-key=places] [data-key=compare]')[3].click(), () => !!key('temp-chart')],
      ['unit', i => click(i % 2 ? 'unit-c' : 'unit-f'), i => key('want').textContent.length > 1],
      ['all', () => click('more'), () => true],
    ],
  },
}
const out = { name: q.get('name'), suite: q.get('suite'), agent: navigator.userAgent, samples: {} }
try {
  const t = performance.now()
  await (window.__boot ? window.__boot() : import(new URL('host.js', location.href).href).then(h => h.ready?.()))
  out.ready = performance.now(); out.boot = out.ready - t
  const suite = suites[out.suite]
  await suite.before()
  out.loaded = performance.now() - 300
  if (q.has('probe')) await window.__probe?.()
  for (let i = -warm; i < rounds; i++) for (const [name, act, right] of suite.ops) {
    await painted(); window.gc?.(); await painted()
    window.__op?.(name, i)
    const a = performance.now()
    act(i + warm)
    for (let k = 0; k < 20; k++) await null
    const b = performance.now()
    document.body.offsetHeight
    const c = performance.now()
    await painted()
    const d = performance.now()
    window.__op?.(null)
    check(right(i + warm), name)
    if (i >= 0) { const s = out.samples[name] ??= { script: [], layout: [], paint: [] }; s.script.push(b - a); s.layout.push(c - a); s.paint.push(d - a) }
  }
  // Typing fast: one key each 16 ms or as soon as the page answers, while the frames are counted.
  if (out.suite !== 'sun' && !q.has('noburst')) {
    const field = out.suite === 'tip' ? 'bill' : 'find', gaps = []
    if (out.suite !== 'tip') { click('fill'); await painted(); await painted() }
    let last = performance.now(), on = true
    const tick = now => { gaps.push(now - last); last = now; on && requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
    const words = out.suite === 'tip' ? ['8', '84', '84.', '84.5', '84.50'] : ['G', 'Gr', 'Gra', 'Grac', 'Grace', 'Grac', 'Gra', 'Gr', 'G', '']
    const from = performance.now()
    const keys = out.suite === 'tip' ? 100 : 20
    for (let i = 0; i < keys; i++) { type(field, words[i % words.length]); await new Promise(r => setTimeout(r, 16)) }
    on = false
    const g = gaps.slice(1)
    out.burst = { ms: performance.now() - from, keys, frames: g.length, dropped: g.reduce((n, x) => n + Math.max(0, Math.round(x / (1000 / 60)) - 1), 0), worst: Math.max(...g) }
  }
  if (performance.measureUserAgentSpecificMemory && q.has('mem')) { click('fill'); await painted(); out.memory = (await performance.measureUserAgentSpecificMemory()).bytes }
} catch (e) { out.error = String(e.stack ?? e) }
await fetch('/result', { method: 'POST', body: JSON.stringify(out) })
document.title = 'done'
