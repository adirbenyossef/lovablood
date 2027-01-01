// node live.mjs TIMES: an edit in an app while someone uses it, from the saved file to the page that answers, in Chromium. Works on a copy.
import { spawnSync, execFile } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { serve, here } from './server.mjs'
import { weather } from './weather.mjs'
const times = +(process.argv[2] ?? 5), exec = promisify(execFile), env = { ...process.env, BLOOD_TOOLCHAIN: 'local' }, blood = join(homedir(), '.blood/toolchains/v0.0.30/blood')
const { origin } = await serve({ routes: { '/meteo/': weather } }), b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch()
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1].toFixed(0), worst = a => Math.max(...a).toFixed(0)
const apps = {
  tip: { use: async p => { await p.fill('[data-key=bill]', '84.50'); await p.click('[data-key=more]'); await p.focus('[data-key=bill]') }, kept: p => p.evaluate(() => [document.querySelector('[data-key=bill]').value, document.querySelector('[data-key=count]').textContent, document.activeElement.dataset.key].join('|')), want: '84.50|3 people|bill',
    word: [/"Split the bill[^"]*"/, i => `"Split the bill ${i}"`, i => `Split the bill ${i}`], logic: [/if people == 0 \{ return \d+ \}/, i => `if people == 0 { return ${i} }`], element: [/v\.text\("h1", "title", "", "[^"]*"\)(; v\.text\("p", "new"[^\n]*)?/, i => `v.text("h1", "title", "", "Split the bill"); v.text("p", "new", "", "\${m.people} people, try ${i}")`, i => `3 people, try ${i}`, 'new'] },
  sun: { use: async p => { await p.locator('[data-key=temp-chart] svg').first().waitFor(); for (let i = 0; i < 3; i++) await p.click('[data-key=warmer]'); await p.locator('[data-key=places] [data-key=open]').nth(2).click(); await p.focus('[data-key=warmer]') }, kept: p => p.evaluate(() => [document.querySelector('[data-key=want]').textContent, document.querySelector('[data-key=place-name]').textContent, document.activeElement.dataset.key, document.querySelectorAll('svg').length].join('|')),
    logic: [/if !d\.ok \{ continue( \/\*\d+\*\/)? \}/, i => `if !d.ok || d.high > ${900 + i}.0 { continue }`, null, null, 'score.blood'], element: [/v\.text\("h1", "title", "", TITLE\)(; v\.text\("p", "new"[^\n]*)?/, i => `v.text("h1", "title", "", TITLE); v.text("p", "new", "", "\${m.wishes.want} wanted, try ${i}")`, i => `try ${i}`, 'new'] },
}
console.log('| app | edit | words on the page after | compiled after | new version answers after (median, worst) | replay and drawing ms | state kept |\n|---|---|---:|---:|---:|---:|---|')
for (const [name, a] of Object.entries(apps)) {
  const W = `/tmp/live-${name}`, out = join(here, 'out', 'live-' + name); rmSync(W, { recursive: true, force: true }); cpSync(`/tmp/vein2-stage/${name}-compiled`, W, { recursive: true }); mkdirSync(out, { recursive: true })
  const files = ['app.blood', ...readdirSync(W + '/plain').filter(f => f !== 'app.blood')]
  const build = async () => { const t = performance.now(); await exec('/tmp/veinc', [W + '/app', ...files], { cwd: W + '/plain' }); await exec(blood, ['build', 'web', '--cdylib', '--target', 'wasm32-unknown-unknown', '--dev', '-o', join(out, 'app.wasm')], { cwd: W, env }); return performance.now() - t }
  await build(); cpSync(`/tmp/vein2-stage/${name}-compiled/app/style.css`, join(out, 'style.css')); writeFileSync(join(out, 'host.js'), readFileSync(join(here, 'runtimes/compiled/vein/host.js'), 'utf8') + readFileSync(join(here, 'runtimes/compiled/live.js'), 'utf8'))
  const p = await b.newPage(); p.on('pageerror', e => console.log('page:', e.message))
  await p.goto(`${origin}/out/live-${name}/?none`); await p.evaluate(async () => { window.h = await import(new URL('host.js', location.href).href); await h.ready() }); await a.use(p)
  const before = await a.kept(p); if (a.want && before !== a.want) throw new Error(before)
  await p.evaluate(() => { window.marked = document.activeElement })
  for (const kind of ['word', 'logic', 'element']) {
    if (!a[kind]) continue
    const [find, put, says, key, where = 'app.blood'] = a[kind], file = `${W}/plain/${where}`, whole = readFileSync(file, 'utf8'), r = { words: [], build: [], all: [], page: [] }; let kept = true
    const base = Date.now() % 1e9 // never an edit that the compiler's cache knows
    for (let i = base; i < base + times; i++) {
      const old = readFileSync(file, 'utf8'); writeFileSync('/tmp/live-old.blood', old); let n = old.replace(find, put(i)); if (n === old) n = whole.replace(find, put(i)); if (n === old) throw new Error('no edit ' + kind)
      const t = performance.now(); writeFileSync(file, n)
      const quick = (await exec('/tmp/veinc', ['--words', '/tmp/live-old.blood', file])).stdout.trim()
      if (quick.startsWith('[')) { const c = await p.evaluate(l => new Promise(d => { const n = h.words(l); requestAnimationFrame(() => d(n)) }), JSON.parse(quick)); if (c) r.words.push(performance.now() - t) }
      r.build.push(await build())
      const m = await p.evaluate(u => h.swap(u).then(r => new Promise(d => requestAnimationFrame(() => d(r)))), `app.wasm?${i}-${kind}`); r.all.push(performance.now() - t); r.page.push(m.replay + m.draw)
      if (says && !(await p.locator(`[data-key=${key ?? 'title'}]`).innerText()).includes(says(i))) throw new Error('the edit is not on the page')
      if (await a.kept(p) !== before || !await p.evaluate(() => marked === document.activeElement)) { kept = await a.kept(p) + ' FOR ' + before }
    }
    console.log(`| ${name} | ${{ word: 'a word', logic: 'a rule', element: 'one more element' }[kind]} | ${r.words.length ? med(r.words) + ' ms' : 'waits'} | ${med(r.build)} ms | ${med(r.all)}, ${worst(r.all)} ms | ${Math.max(...r.page).toFixed(1)} | ${kept === true ? 'yes, with the focus' : kept} |`)
    writeFileSync(file, whole)
  }
  await p.locator('[data-key=' + (name === 'tip' ? 'more' : 'cooler') + ']').click(); await p.close()
}
process.exit(0)
