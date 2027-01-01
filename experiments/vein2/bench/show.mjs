// node show.mjs FILE [script|layout|paint]: the median, p95 and p99 in ms over all passes.
import { readFileSync } from 'node:fs'
const [file, what = 'script'] = process.argv.slice(2), by = {}
for (const l of readFileSync(file, 'utf8').trim().split('\n')) { const r = JSON.parse(l); if (r.error) continue; const t = by[r.name] ??= { n: 0, boot: [], ready: [], burst: [] }; t.n++; t.boot.push(r.boot); t.ready.push(r.ready); if (r.burst) t.burst.push(r.burst); for (const k in r.samples) (t[k] ??= []).push(...r.samples[k][what]) }
const at = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] }, f = x => x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)
const names = Object.keys(by), ops = Object.keys(by[names[0]]).filter(k => !['n', 'burst'].includes(k))
console.log(`| ${what} ms, p50 / p95 / p99 | ${names.join(' | ')} |\n|---|${names.map(() => '---:|').join('')}`)
for (const o of ops) console.log(`| ${o} | ${names.map(n => by[n][o]?.length ? [.5, .95, .99].map(p => f(at(by[n][o], p))).join(' / ') : '-').join(' | ')} |`)
if (by[names[0]].burst.length) console.log(`| typing burst: ms, frames, dropped, worst gap | ${names.map(n => { const b = by[n].burst; return ['ms', 'frames', 'dropped', 'worst'].map(k => f(at(b.map(x => x[k]), .5))).join(', ') }).join(' | ')} |`)
