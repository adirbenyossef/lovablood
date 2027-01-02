// Duplicating and deleting a project: what a copy has, what it must not have, what goes, what stays,
// and when deleting is refused. The bundled example is built, so no model is needed.
//   node tests/remove.mjs [FOLDER FOR SCREENSHOTS]
// In the Lab: after a change to cli/leftovers, cli/project, cli/remove, studio/rows
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanUp, freePort } from './suite.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'lovablood-remove-'))
const projects = join(home, 'projects'), apps = join(home, 'lovablood/apps')
const port = await freePort()
const at = `http://localhost:${port}`
const server = spawn(join(root, 'dist/lovablood'), [String(port)], { env: { ...process.env, LOVABLOOD_HOME: projects, XDG_CONFIG_HOME: home }, stdio: ['ignore', 'ignore', 'inherit'] })
// Stands in for a worker that is busy.
const busy = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 600000)', join(home, 'projects/duel')], { stdio: 'ignore' })
const post = (path, body = '', headers = { 'x-lovablood': '1' }) => fetch(at + path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })
const project = async id => (await fetch(`${at}/api/p/${id}`)).json()
const until = async (what, test) => { for (let i = 0; i < 600; i++) { if (await test()) return; await new Promise(r => setTimeout(r, 100)) } assert.fail('waited too long: ' + what) }
const own = (id, ...path) => join(projects, id, '.lovablood', ...path)
const git = (id, ...args) => execFileSync('git', args, { cwd: join(projects, id), encoding: 'utf8' }).trim()
const refused = async (id, name, why) => {
  const r = await post(`/api/p/${id}/delete`, name)
  assert.ok(r.status === 409 && why.test(await r.text()), `${id} was not refused: ${r.status}`)
}
const inodes = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => statSync(join(f.parentPath ?? f.path, f.name)).ino)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, deviceScaleFactor: shots ? 2 : 1 })
page.setDefaultTimeout(30000)
const shot = async name => shots && page.screenshot({ path: join(shots, name + '.png') })
const press = name => page.getByRole('button', { name, exact: true }).click()
const menu = async name => { await page.locator('[data-key=name-spot] [data-key=name]').click(); await press(name) }
const dialog = page.getByRole('dialog')
try {
  await until('the server', () => fetch(at).then(() => true, () => false))
  await page.goto(at)
  await page.getByRole('button', { name: 'An example' }).click()
  await page.locator('.event.version').waitFor({ timeout: 60000 })
  await until('the example', async () => !(await project('duel')).running)
  // Everything a project can gather beside its app.
  const key = 're_' + 'k'.repeat(24)
  const setup = await post('/api/p/duel/data/setup', { op: 'mail', value: key, name: 'you@example.com', email: 'you@example.com' })
  assert.equal(setup.status, 200, await setup.text())
  assert.equal(readdirSync(apps).length, 1)
  assert.equal((await post('/api/p/duel/files?name=notes.txt', 'private notes')).status, 200)
  mkdirSync(own('duel', 'data'), { recursive: true }); writeFileSync(own('duel', 'data/row'), 'private row')
  writeFileSync(own('duel', 'transcript-x.jsonl'), 'private words')
  const place = { service: 'app-duel-abcdef', project: 'my-shop-1', zone: 'us-central1', url: 'https://app-duel.example.run.app', bucket: 'app-duel-abcdef-data', secret_sha: 'x', noted: true, made: [{ kind: 'bucket', name: 'app-duel-abcdef-data', project: 'my-shop-1', ours: true }] }
  const publish = p => writeFileSync(own('duel', 'publish.json'), typeof p === 'string' ? p : JSON.stringify(p))
  publish(place)

  await menu('Duplicate')
  await page.locator('[data-key=name-spot] [data-key=name]', { hasText: 'Duel 2' }).waitFor()
  await page.getByText('This is a copy of Duel', { exact: false }).waitFor()
  await until('the copy', async () => { const p = await project('duel-2'); return !p.running && p.preview })
  await page.frameLocator('iframe[data-key=preview]').getByText("Can't decide?").waitFor()
  await shot('copy')
  assert.equal(git('duel-2', 'log', '--format=%H %s'), git('duel', 'log', '--format=%H %s'))
  assert.equal(git('duel-2', 'status', '--porcelain') + git('duel-2', 'remote') + git('duel-2', 'for-each-ref', 'refs/remotes'), '')
  const p = await project('duel-2')
  assert.deepEqual([p.name, p.live, p.stays, p.attached.length], ['Duel 2', '', '', 0])
  assert.deepEqual([p.left, p.left_unsure, p.built_in], [[], false, ''])
  assert.ok(!p.events.some(e => e.kind === 'user'))
  for (const f of ['publish.json', 'secrets-id', 'data', 'files', 'transcript-x.jsonl', 'approvals.json']) assert.ok(!existsSync(own('duel-2', f)), 'the copy has ' + f)
  assert.ok(!existsSync(join(projects, 'duel-2/.git/objects/info/alternates')))
  const first = new Set(inodes(join(projects, 'duel/.git')))
  assert.ok(!inodes(join(projects, 'duel-2/.git')).some(i => first.has(i)), 'both histories share a file')
  assert.equal(readdirSync(apps).length, 1)
  console.log('ok  a copy has the app and its history under a free name, and nothing private')

  // Even when somebody made git keep the private folder.
  cpSync(join(projects, 'duel'), join(projects, 'kept'), { recursive: true, filter: f => !/\.lovablood\/(db|out)/.test(f) })
  writeFileSync(join(projects, 'kept/.gitignore'), '')
  git('kept', 'add', '-A'); git('kept', '-c', 'user.name=a', '-c', 'user.email=a@example.com', 'commit', '-qm', 'All of it')
  assert.ok(git('kept', 'ls-files').includes('.lovablood/publish.json'))
  const third = await (await post('/api/p/kept/duplicate')).text()
  assert.equal(third, 'duel-3')
  for (const f of ['publish.json', 'secrets-id', 'data', 'files']) assert.ok(!existsSync(own(third, f)), 'the copy has ' + f)
  await until('the third', async () => !(await project(third)).running)
  console.log('ok  a private folder that was recorded in git is not copied either')

  // "kept" was copied by hand, so it uses the same saved keys as "duel".
  for (const id of ['duel', 'duel-2']) assert.equal((await post('/api/automations', { op: 'add', new: { project: id, text: 'Look at ' + id, mode: 'chat', every: 'week' } })).status, 200)
  const automations = async () => (await (await post('/api/automations', { op: 'list' })).json()).map(a => a.project)
  await press('Show or hide the sidebar')
  await page.locator('[data-key=project-duel] [data-key=open]').click()
  await page.getByText('Open live app').waitFor()
  await menu('Delete')
  await dialog.getByText('This app is live at https://app-duel.example.run.app', { exact: false }).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Delete' }).count(), 0)
  await shot('delete-live')
  await refused('duel', 'Duel', /live at https:\/\/app-duel/)
  publish('{"url": "https://app-du')
  await refused('duel', 'Duel', /can't read whether this app is live/)
  publish({ ...place, url: '' })
  // Offline, but its timer would be left behind with nobody who knows its name.
  publish({ ...place, url: '', timer: 'app-duel-abcdef', timer_zone: 'us-central1' })
  await refused('duel', 'Duel', /timer of this app, app-duel-abcdef, is still in your Google Cloud project my-shop-1/)
  await dialog.getByText('Press Publish, then Delete the timer', { exact: false }).waitFor()
  publish({ ...place, url: '' })
  writeFileSync(own('duel', 'run'), String(busy.pid))
  await dialog.getByText('Lovablood is working on this project', { exact: false }).waitFor()
  await refused('duel', 'Duel', /is working on this project/)
  unlinkSync(own('duel', 'run'))
  await refused('duel', 'Duel 2', /another name now/)
  assert.equal((await post('/api/p/duel/delete', 'Duel', {})).status, 403)
  assert.ok(existsSync(own('duel', 'info.json')) && readdirSync(apps).length === 1)
  assert.deepEqual((await automations()).sort(), ['duel', 'duel-2'])
  console.log('ok  a live app, one that is being worked on, and one that changed its name are not deleted')

  mkdirSync(join(home, 'elsewhere')); cpSync(own('duel-2', 'info.json'), join(home, 'elsewhere/.lovablood/info.json'))
  symlinkSync(join(home, 'elsewhere'), join(projects, 'linked'))
  mkdirSync(join(projects, 'half')); symlinkSync(join(home, 'elsewhere/.lovablood'), join(projects, 'half/.lovablood'))
  mkdirSync(join(projects, 'photos')); writeFileSync(join(projects, 'photos/one.txt'), 'mine')
  for (const id of ['linked', 'half']) await refused(id, 'Duel 2', /isn't a project's own folder/)
  for (const id of ['photos', '..', '%2e%2e', '..%2felsewhere', '.uploads', 'nothing']) assert.ok([400, 404].includes((await post(`/api/p/${id}/delete`, 'x')).status), id)
  assert.ok(existsSync(join(home, 'elsewhere/.lovablood/info.json')) && existsSync(join(projects, 'photos/one.txt')))
  console.log('ok  links, other folders and made-up ids are never deleted')

  // A link inside a project goes, and what it leads to stays.
  symlinkSync(join(projects, 'photos'), join(projects, 'duel/app/photos'))
  await dialog.getByRole('heading', { name: 'Delete Duel?' }).waitFor()
  await dialog.getByText('the bucket app-duel-abcdef-data', { exact: false }).waitFor()
  await shot('delete')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.ok(existsSync(join(projects, 'duel')))
  await menu('Delete')
  const before = readdirSync(projects).filter(f => f !== 'duel').sort()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('.home').first().waitFor()
  assert.deepEqual(readdirSync(projects).sort(), before)
  assert.ok(existsSync(join(projects, 'photos/one.txt')))
  assert.deepEqual(await automations(), ['duel-2'])
  assert.equal(readdirSync(apps).length, 1, 'the keys that another project uses are gone')
  assert.equal((await fetch(`${at}/api/p/duel`)).status, 404)
  git('duel-2', 'fsck', '--full')
  console.log('ok  deleting asks first, names the project, and takes only its folder and automations')

  await page.locator('[data-key=project-duel-2] [data-key=open]').waitFor()
  assert.equal(await page.locator('[data-key=project-duel]').count(), 0)

  // The dots beside a project work on that one, at home and in the rail of another project.
  const row = page.locator(`[data-key=project-${third}]`), options = page.locator('.row-menu')
  const open = async () => {
    await row.hover(); await row.locator('.row-more').click(); await options.waitFor()
    // Nothing cuts it off or lies over it.
    assert.deepEqual(await options.getByRole('button').evaluateAll(all => all.filter(n => { const r = n.getBoundingClientRect(); return !n.contains(document.elementFromPoint(r.left + 9, r.top + 9)) || !n.contains(document.elementFromPoint(r.right - 9, r.bottom - 9)) }).length), 0)
  }
  await open(); await shot('row-menu')
  const off = await row.locator('.row-more').evaluate(n => { const [a, b] = [n, n.querySelector('i')].map(x => x.getBoundingClientRect()); return [a.left + a.right - b.left - b.right, a.top + a.bottom - b.top - b.bottom] })
  assert.ok(off.every(x => Math.abs(x) < .5), `the dots are not in the middle of their button: ${off}`)
  await page.keyboard.press('Escape'); await options.waitFor({ state: 'detached' })
  assert.ok(await row.locator('.row-more').evaluate(n => n === document.activeElement), 'the focus is not back at the dots')
  await open(); await options.getByRole('button', { name: 'Rename' }).click()
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('From home'); await shot('row-rename'); await page.keyboard.press('Enter')
  await row.getByText('From home').waitFor()
  await page.locator('[data-key=project-duel-2] [data-key=open]').click(); await page.locator('.space').waitFor()
  await open(); await shot('row-menu-rail'); await options.getByRole('button', { name: 'Rename' }).click()
  // The rail doesn't fold over the field when someone presses elsewhere.
  await page.mouse.move(900, 20); await page.mouse.click(900, 20); await page.waitForTimeout(700)
  assert.ok((await row.locator('.row-name').boundingBox()).width > 150, 'the field for the name is squeezed')
  await row.getByLabel("The project's name").focus()
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('From the rail'); await page.keyboard.press('Enter')
  await until('the new name', async () => (await project(third)).name === 'From the rail')
  assert.equal((await project('duel-2')).name, 'Duel 2')
  await open()
  const [file] = await Promise.all([page.waitForEvent('download'), options.getByRole('button', { name: 'Download the code' }).click()])
  assert.ok(file.url().endsWith(`/api/p/${third}/export`))
  await open(); await options.getByRole('button', { name: 'Delete' }).click()
  await dialog.getByRole('heading', { name: 'Delete From the rail?' }).waitFor()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.waitFor({ state: 'detached' }); await row.waitFor({ state: 'detached' })
  assert.ok(!existsSync(join(projects, third)) && existsSync(join(projects, 'duel-2')))
  assert.equal(await page.locator('[data-key=name-spot] [data-key=name]').innerText(), 'Duel 2')
  console.log('ok  the dots beside a project rename, download and delete it without opening it')

  writeFileSync(join(apps, 'f'.repeat(32)), 'of another project')
  writeFileSync(own('kept', 'publish.json'), '{}')
  const name = (await project('kept')).name
  assert.equal((await post('/api/p/kept/delete', name)).status, 200)
  assert.deepEqual(readdirSync(apps), ['f'.repeat(32)])
  // A number that leads elsewhere deletes nothing.
  writeFileSync(join(home, 'precious'), 'mine')
  writeFileSync(own('duel-2', 'secrets-id'), '././././././././././../../precious'.slice(-32))
  assert.equal(join(apps, readFileSync(own('duel-2', 'secrets-id'), 'utf8')), join(home, 'precious'))
  assert.equal((await post('/api/p/duel-2/delete', 'Duel 2')).status, 200)
  assert.ok(existsSync(join(home, 'precious')))
  assert.deepEqual(await automations(), [])
  console.log("ok  a project's saved keys go with it, and nobody else's")
} catch (e) { if (shots) await page.screenshot({ path: join(shots, 'remove-failed.png') }).catch(() => {}); throw e } finally {
  await cleanUp(home, [server, busy], browser)
}
