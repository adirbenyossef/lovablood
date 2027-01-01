// node scroll.mjs BROWSER NAME...: 10,000 rows in `v.rows`. Scrolls evenly and jumps, and looks in each frame, before it is painted, whether rows are missing in sight.
import { inside } from './open.mjs'
const [browser, ...names] = process.argv.slice(2)
const pick = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.ceil(p * a.length) - 1)], show = a => [.5, .95, .99].map(p => pick(a, p).toFixed(2)).join(' / ')
for (const name of names) {
  const errors = [], r = await inside(browser, `/out/scroll-${name}/?check`, async () => {
    const host = await import(new URL('host.js', location.href).href); await host.ready?.()
    const frame = () => new Promise(requestAnimationFrame), key = k => document.querySelector(`[data-key="${k}"]`)
    key('fill').click(); await frame(); await frame()
    const list = key('orders'), all = key('all'), H = 29, out = { script: [], gaps: [], blank: 0, frames: 0, jump: [], wrong: null, most: 0 }
    let t = 0
    addEventListener('scroll', () => { t = performance.now() }, true); list.addEventListener('scroll', () => out.script.push(performance.now() - t))
    const inSight = () => {
      const a = Math.floor(list.scrollTop / H), b = Math.min(10000, Math.ceil((list.scrollTop + list.clientHeight) / H)), rows = all.children
      const first = +rows[0].getAttribute('aria-posinset') - 1, end = first + rows.length
      out.most = Math.max(out.most, rows.length)
      if (rows[0].offsetTop - all.offsetTop !== first * H) out.wrong ??= `row ${first} is at ${rows[0].offsetTop - all.offsetTop}`
      for (const i of [a, b - 1]) if (i >= first && i < end && rows[i - first].firstChild.textContent !== String(10000 + i)) out.wrong ??= `row ${i} says ${rows[i - first].firstChild.textContent}`
      return a >= first && b <= end
    }
    for (const speed of [40, 400, 2000]) {
      list.scrollTop = 0; await frame(); await frame(); let last = await frame()
      const blank = out.blank, frames = out.frames
      for (let i = 0; i < 120; i++) { list.scrollTop += speed; const now = await frame(); out.gaps.push(now - last); last = now; out.frames++; await null; if (!inSight()) out.blank++ }
      ;(out.by ??= {})[speed] = `${out.blank - blank}/${out.frames - frames}`
    }
    for (let i = 0; i < 40; i++) { await frame(); const a = performance.now(); list.scrollTop = (i * 7919 % 9900) * H; await frame(); if (!inSight()) { await frame(); if (!inSight()) out.wrong ??= 'a jump shows nothing' } out.jump.push(performance.now() - a) }
    out.focus = (() => { const b = all.children[12].querySelector('button'); b.focus(); return document.activeElement === b })()
    list.scrollTop += 29 * 3; await frame(); await frame(); out.stays = document.activeElement.dataset.key
    if (host.whole) { const w = document.createElement('div'); w.innerHTML = host.whole(); const norm = h => h.replace(/ data-(click|input)="\d*"/g, '').replace(/ style=""/g, ''); const A = norm(all.outerHTML), B = norm(w.querySelector('[data-key=all]').outerHTML); if (A.length !== B.length) out.wrong ??= 'not what the app draws: ' + A.slice(0, 300) + ' FOR ' + B.slice(0, 300) }
    return out
  }, null, { errors })
  if (!r.script) { console.log(browser, name, r, errors); continue }
  console.log(`${browser} ${name}: script ms p50/p95/p99 ${show(r.script)}; frame gaps ${show(r.gaps)}; frames with rows missing ${JSON.stringify(r.by)}; jump to frame ${show(r.jump)}; rows on the page at most ${r.most}; focus ${r.focus} then ${r.stays}; ${r.wrong ?? 'every row right'} ${errors.slice(0, 2).join(' | ')}`)
}
process.exit(0)
