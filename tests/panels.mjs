// The Database, Users, Storage and Secrets screens on the preview's data, under the umask that many
// Linux users have. The model is scripted. tests/data.mjs covers the server behind them.
//   node tests/panels.mjs [FOLDER FOR SCREENSHOTS]
// In the Lab: after a change to cli/backup, cli/csv, cli/data, studio/accounts, studio/backup, studio/csv, studio/data
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeModel } from './fake_model.mjs'
import { cleanUp, freePort } from './suite.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'lovablood-panels-'))
const model = await fakeModel([
  { tool: 'write_file', input: { path: 'app/app_tests.blood', content: 'namespace app\n\ntest "it has a name" { assert TITLE == "Club" }\n' } },
  { tool: 'write_file', input: { path: 'app/app.blood', content: readFileSync(join(root, 'tests/club.blood'), 'utf8') } },
  { text: 'Your club is open.' },
])
const port = await freePort()
const at = `http://localhost:${port}`
process.umask(0o002)
const server = spawn(join(root, 'dist/lovablood'), [String(port)], { env: { ...process.env, LOVABLOOD_HOME: join(home, 'projects'), XDG_CONFIG_HOME: home, LOVABLOOD_LOCAL_URL: model.url }, stdio: ['ignore', 'ignore', 'inherit'] })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 820 }, deviceScaleFactor: shots ? 2 : 1 })
page.setDefaultTimeout(15000)
const shot = async name => shots && page.screenshot({ path: join(shots, name + '.png') })
const press = name => page.getByRole('button', { name, exact: true }).click()
const post = (path, body) => fetch(at + path, { method: 'POST', headers: { 'x-lovablood': '1' }, body: JSON.stringify(body) })
try {
  for (let i = 0; i < 50; i++) { try { await fetch(at + '/api/home'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
  const id = await (await post('/api/projects', { mode: 'build', text: 'A club page', provider: 'local', model: 'scripted' })).text()
  await page.goto(at)
  await page.getByRole('button', { name: /Club/ }).first().click()
  await page.locator('.event.version').waitFor({ timeout: 60000 })
  console.log('ok  an app is built under a umask of 002')
  for (const [text, photo] of [['Bring snacks on Friday', ''], ['New court booked', '']]) assert.equal((await post(`/api/p/${id}/data/preview`, { op: 'insert', table: 'posts', row: JSON.stringify({ text, photo }) })).status, 200)
  const app = page.frameLocator('iframe[data-key=preview]')
  await app.getByLabel('Email').fill('sam@example.com')
  await app.getByLabel('Password').fill('correct horse')
  await app.getByRole('button', { name: 'Sign up' }).click()
  await app.getByText('Signed in as sam@example.com').waitFor()
  await app.locator('input[type=file]').setInputFiles(join(root, 'studio/web/duel.png'))
  await app.getByText('Photo ready').waitFor()

  await press('More'); await press('Database')
  await page.getByRole('cell', { name: 'New court booked' }).waitFor()
  // From the keyboard: the form comes above the table, and the focus has to go with it.
  await page.locator('tr', { hasText: 'New court' }).getByRole('button', { name: 'Edit this row' }).press('Enter')
  await page.waitForFunction(() => document.activeElement.ariaLabel === 'text')
  await page.getByLabel('text', { exact: true }).fill('New court booked for Sunday')
  await shot('panel-database')
  await press('Save')
  await page.getByRole('cell', { name: 'New court booked for Sunday' }).waitFor()
  const snacks = page.locator('tr', { hasText: 'snacks' })
  await snacks.getByRole('button', { name: 'Delete this row' }).click()
  assert.equal(await snacks.count(), 1, 'one click deleted a row')
  await snacks.getByRole('button', { name: 'Delete this row' }).click()
  await snacks.waitFor({ state: 'detached' })
  await press('Add a row')
  await page.getByLabel('text', { exact: true }).fill('Added by hand')
  await press('Save')
  await page.getByRole('cell', { name: 'Added by hand' }).waitFor()
  console.log('ok  rows are shown, edited, added, and deleted on the second click')

  // A new row that is on its way is not sent again, and one that is lost keeps what was typed.
  let lose = false
  const data = `**/api/p/${id}/data/preview`
  await page.route(data, async route => {
    if (!route.request().postData()?.includes('"op":"insert"')) return route.continue()
    if (lose) { lose = false; return route.abort() }
    await new Promise(done => setTimeout(done, 1000))
    await route.continue()
  })
  const added = async text => {
    await page.getByRole('cell', { name: text }).first().waitFor()
    await page.waitForTimeout(500)
    return (await (await post(`/api/p/${id}/data/preview`, { op: 'rows', table: 'posts' })).json()).filter(r => r.text === text).length
  }
  const field = page.getByLabel('text', { exact: true }), save = page.getByRole('button', { name: 'Save', exact: true })
  await press('Add a row')
  await field.fill('Pressed twice')
  await save.dblclick()
  assert.equal(await added('Pressed twice'), 1, 'a double click on Save added the row twice')
  await press('Add a row')
  await field.fill('Entered twice')
  await field.press('Enter')
  await page.keyboard.press('Enter')
  assert.equal(await added('Entered twice'), 1, 'two presses of Enter added the row twice')
  lose = true
  await press('Add a row')
  await field.fill('Lost once')
  // With the keyboard alone: the focus comes back to the field, and leaves with the form once the row is in.
  await field.press('Enter')
  await page.getByText("Lovablood isn't running").waitFor()
  assert.equal(await field.inputValue(), 'Lost once')
  await page.waitForFunction(() => document.activeElement.ariaLabel === 'text')
  await page.keyboard.press('Enter')
  assert.equal(await added('Lost once'), 1)
  await page.waitForFunction(() => document.activeElement.tagName === 'H2')
  await page.unroute(data)
  // The parts below count the rows of this table.
  const mine = ['Pressed twice', 'Entered twice', 'Lost once']
  for (const r of await (await post(`/api/p/${id}/data/preview`, { op: 'rows', table: 'posts' })).json()) if (mine.includes(r.text)) await post(`/api/p/${id}/data/preview`, { op: 'delete', table: 'posts', id: r.id })
  console.log('ok  a double click or a second Enter adds a new row once, and a lost save can be tried again')

  // A number that was saved as a text before keeps the app from reading the table, and can be put right.
  const posts = async a => (await post(`/api/p/${id}/data/preview`, { table: 'posts', ...a })).json()
  const stars = async () => (await posts({ op: 'rows' })).filter(r => 'stars' in r).map(r => r.stars).sort()
  for (const n of [2, 3, '4']) await posts({ op: 'insert', row: JSON.stringify({ text: `Stars ${n}`, photo: '', stars: n }) })
  await press('Storage'); await press('Database')
  const starred = page.locator('tbody tr', { hasText: 'Stars 4' })
  await starred.getByRole('button', { name: 'Edit this row' }).click()
  await page.getByLabel('stars', { exact: true }).fill('2,5')
  await press('Save')
  await page.getByText('stars: "2,5" isn\'t a whole number.').waitFor()
  assert.equal(await page.getByLabel('stars', { exact: true }).inputValue(), '2,5', 'what was typed is gone')
  await shot('panel-row-wrong')
  await page.getByLabel('stars', { exact: true }).fill('5')
  await press('Save')
  await starred.getByRole('cell', { name: '5', exact: true }).waitFor()
  assert.deepEqual(await stars(), [2, 3, 5])
  for (const r of (await posts({ op: 'rows' })).filter(r => 'stars' in r)) await posts({ op: 'delete', id: r.id })
  await press('Storage'); await press('Database')
  console.log('ok  a value of another kind is refused, and one that went wrong before can be put right')

  const table = page.locator('[data-key=csv]'), bring = text => page.getByLabel('Add from CSV').setInputFiles({ name: 'posts.csv', mimeType: 'text/csv', buffer: Buffer.from(text) })
  const hard = ['=HYPERLINK("http://x")', 'one\r\ntwo', 'a, "b"; c', 'שלום 日本 Ærlig 🩸']
  await bring('Text,photo,Mood\n' + hard.map(t => `"${t.replaceAll('"', '""')}",,good`).join('\n') + '\n"never","ends')
  await page.getByText('In row 6 a cell begins with a quotation mark').waitFor()
  await bring(Buffer.from([0x54, 0x0a, 0xe6, 0x0a]))
  await page.getByText("This file isn't in UTF-8").waitFor()
  await bring('text\n' + 'x'.repeat(5_000_001))
  await page.getByText('It can be 5 MB at most').waitFor()
  await bring('Text,photo,Mood\n' + hard.map((t, i) => `"${t.replaceAll('"', '""')}",,${i}`).join('\n') + '\n')
  assert.equal(await table.getByLabel('Where Text goes').inputValue(), 'text')
  assert.equal(await table.getByLabel('What Mood is').inputValue(), 'whole')
  await table.getByText('This is a guess, because no row has a value here yet').waitFor()
  await table.getByLabel('What Mood is').selectOption('yes')
  await table.getByText('Row 4, Mood: "2" isn\'t yes or no.').waitFor()
  assert.equal(await table.getByText('This is a guess').count(), 0, 'a kind that someone chose is still called a guess')
  assert.equal(await table.getByRole('button', { name: /^Add/ }).count(), 0, 'a file with a mistake can be added')
  await shot('panel-csv-wrong')
  await table.getByLabel('Where Mood goes').selectOption('')
  await table.getByRole('button', { name: 'Add 4 rows' }).waitFor()
  await shot('panel-csv')
  const count = async () => (await (await post(`/api/p/${id}/data/preview`, { op: 'overview' })).json()).tables[0].rows
  assert.equal(await count(), 2, 'rows were saved before anyone said so')
  await table.getByRole('button', { name: 'Add 4 rows' }).click()
  await page.getByText('Added 4 rows to posts.').waitFor()
  await page.getByRole('cell', { name: hard[3] }).waitFor()
  assert.equal(await count(), 6)
  // More rows than one page, and out again: the download has them all, and going back in they are the same.
  await bring('text,photo\n' + Array.from({ length: 250 }, (_, i) => `row ${i},`).join('\n'))
  await table.getByRole('button', { name: 'Add 250 rows' }).click()
  await page.getByText('Added 250 rows to posts.').waitFor()
  const [file] = await Promise.all([page.waitForEvent('download'), press('Download CSV')])
  assert.equal(file.suggestedFilename(), 'posts.csv')
  const csv = readFileSync(await file.path(), 'utf8')
  assert.equal(csv.split('\r\n').length, 256 + 1 + 1 + 1, 'not every row is in the download')
  assert.ok(csv.startsWith('\ufeff"text","photo","id","owner","at"\r\n') && csv.includes(`"'=HYPERLINK(""http://x"")"`))
  assert.ok(!readdirSync(join(home, 'projects', id, '.lovablood')).some(f => f.endsWith('.csv') || f === 'import.json'), 'a copy of the rows was left behind')
  await bring(csv)
  await table.getByRole('button', { name: 'Add 256 rows' }).click()
  await page.getByText('Added 256 rows to posts.').waitFor()
  const read = async skip => (await (await post(`/api/p/${id}/data/preview`, { op: 'rows', table: 'posts', skip })).json()).map(r => [r.text, r.photo])
  const newest = [...await read(0), ...await read(100), ...await read(200)].slice(0, 256)
  const before = [...await read(256), ...await read(356), ...await read(456)]
  assert.deepEqual(newest, before)
  assert.deepEqual(newest.slice(250, 254).map(r => r[0]).reverse(), hard)
  await bring('text\nchanged my mind')
  await table.getByRole('button', { name: 'Cancel' }).click()
  await table.waitFor({ state: 'detached' })
  assert.equal(await count(), 512)
  console.log('ok  a CSV goes in after its mistakes are said, and a table comes out whole and harmless')

  await press('Users')
  await page.getByText('sam@example.com').waitFor()
  await page.getByLabel('Email of someone to add').fill('riley@example.com')
  await press('Add')
  await page.locator('.made code').waitFor()
  assert.ok((await page.locator('.made code').textContent()).length >= 12)
  await shot('panel-users')
  await press('Done')
  const riley = page.locator('.file-list li', { hasText: 'riley' })
  await riley.getByRole('button', { name: 'Admin' }).click()
  await riley.locator('[aria-pressed=true]').waitFor()
  console.log('ok  people are added with a password shown once, and made admins')

  await press('Storage')
  await page.waitForFunction(() => document.querySelector('.face img')?.naturalWidth > 0)
  await shot('panel-storage')

  // Everything about the preview's data goes out and comes back, and the state in between is kept as well.
  await press('Backups')
  await page.getByText("The file holds people's data, and it isn't encrypted.").waitFor()
  await shot('panel-backups')
  const own = name => join(home, 'projects', id, '.lovablood', name)
  const kept = () => existsSync(own('backups')) ? readdirSync(own('backups')) : []
  const ask = async body => { const r = await post(`/api/p/${id}/data/preview`, body), text = await r.text(); assert.equal(r.status, 200, text); return JSON.parse(text) }
  // As one short sum, because a difference here would print hundreds of rows.
  const state = async () => createHash('sha256').update(JSON.stringify([{ ...await ask({ op: 'overview' }), bytes: 0 }, await ask({ op: 'rows', table: 'posts' }), await ask({ op: 'users' }), await ask({ op: 'files' })])).digest('hex')
  const [out] = await Promise.all([page.waitForEvent('download'), press('Download a backup')])
  assert.match(out.suggestedFilename(), /^[a-z0-9-]+-preview-20\d\d-\d\d-\d\d-\d{4}\.backup$/)
  const backup = readFileSync(await out.path()), duel = readFileSync(join(root, 'studio/web/duel.png'))
  assert.ok(backup.includes('sam@example.com') && backup.includes(duel))
  assert.ok(!backup.includes('"_sessions"') && !backup.includes('a-weather-key') && !backup.includes(readFileSync(own('secrets-id'), 'utf8').trim()))
  const passing = () => existsSync(own('backup-passing')) ? readdirSync(own('backup-passing')) : []
  assert.deepEqual(passing(), [], 'the download was left behind')
  assert.equal(statSync(own('backup-passing')).mode & 0o077, 0, 'others on this computer can read a download')
  // One that the browser never fetched goes after a day.
  await post(`/api/p/${id}/data/preview`, { op: 'backup-make' })
  assert.deepEqual(passing(), ['preview.backup'])
  assert.deepEqual(readdirSync(own('.')).filter(n => /backup/.test(n)), ['backup-passing'], 'a backup lies in the open')
  await post(`/api/p/${id}/data/preview`, { op: 'backup-list' })
  assert.deepEqual(passing(), ['preview.backup'])
  const lately = Date.now() / 1000 - 25 * 3600
  utimesSync(own('backup-passing/preview.backup'), lately, lately)
  await post(`/api/p/${id}/data/preview`, { op: 'backup-list' })
  assert.deepEqual(passing(), [], 'an old download stayed')
  const was = await state()
  // Someone deletes the wrong things.
  const [picture] = await ask({ op: 'files' })
  await ask({ op: 'delete-file', id: picture.id })
  for (const r of (await ask({ op: 'rows', table: 'posts' })).slice(0, 5)) await ask({ op: 'delete', table: 'posts', id: r.id })
  await ask({ op: 'insert', table: 'posts', row: '{"text":"added since","photo":""}' })
  const broken = await state(), bringBack = bytes => page.getByLabel('Open a backup in the preview').setInputFiles({ name: 'x.backup', mimeType: '', buffer: bytes })
  const wrong = Buffer.from(backup); wrong[backup.indexOf('sam@example.com')] = 'p'.charCodeAt(0)
  for (const [bytes, words] of [[wrong, 'This backup is damaged'], [backup.subarray(0, backup.length - 9), 'This backup is damaged'], [duel, "This file isn't a backup that Lovablood made."]]) {
    await bringBack(bytes)
    await page.getByText(words).waitFor()
    assert.deepEqual(passing(), [], 'a refused file was kept')
  }
  const other = await (await post('/api/projects', { text: 'Duel', provider: 'demo' })).text()
  for (let i = 0; i < 300 && (await (await fetch(`${at}/api/p/${other}`)).json()).running; i++) await page.waitForTimeout(200)
  const foreign = await fetch(`${at}/api/p/${other}/backup/preview`, { method: 'POST', headers: { 'x-lovablood': '1' }, body: backup })
  assert.match(await foreign.text(), /is of another app, Club/)
  assert.equal((await fetch(`${at}/api/p/${id}/backup/preview`, { method: 'POST', body: backup })).status, 403)
  assert.equal((await fetch(`${at}/api/p/${id}/backup/preview`, { method: 'POST', headers: { 'x-lovablood': '1' }, body: Buffer.alloc(200_000_001) })).status, 413)
  for (const op of ['backup-rows', 'backup-file', 'backup-tidy', 'backup-done']) assert.equal((await post(`/api/p/${id}/data/preview`, { op })).status, 404, op + ' can be asked for alone')
  const sheet = page.locator('[data-key=backup]')
  await bringBack(backup)
  await sheet.getByText(/^Made 20.* UTC/).waitFor()
  assert.deepEqual(await sheet.locator('[data-key="t-posts"] td').allTextContents(), ['508', '512'])
  assert.deepEqual(await sheet.locator('[data-key=files] td').allTextContents(), ['0', '1'])
  await shot('panel-backup')
  await sheet.getByRole('button', { name: 'Open it in the preview...' }).click()
  await sheet.getByText('Lovablood first makes a backup of how it is now').waitFor()
  assert.equal(await state(), broken, 'something changed before the yes')
  // Without a backup of the present state nothing starts.
  writeFileSync(own('backups'), 'in the way')
  await sheet.getByRole('button', { name: 'Yes, replace the data of the preview' }).click()
  await page.getByText('could not be written on this computer, so nothing was changed').waitFor()
  assert.equal(await state(), broken)
  rmSync(own('backups'))
  await sheet.getByRole('button', { name: 'Yes, replace the data of the preview' }).click()
  await page.getByText(/is open in the preview\. Reload the preview/).waitFor()
  assert.equal(await state(), was)
  const base = (await (await fetch(`${at}/api/p/${id}`)).json()).preview.replace(/index\.html.*$/, '')
  assert.ok(Buffer.from(await (await fetch(new URL(base + '_files/' + picture.id, at))).arrayBuffer()).equals(duel), 'the picture is not back')
  assert.equal(kept().length, 1)
  assert.equal(statSync(own('backups')).mode & 0o077, 0, 'others on this computer can read the backups')
  assert.equal(statSync(own('data')).mode & 0o077, 0, 'others on this computer can read what came back')
  assert.ok(passing().length === 0 && !(existsSync(own('data/restore')) && readdirSync(own('data/restore')).length), 'a copy of the rows was left behind')
  // The state that was replaced can come back in the same way.
  await page.getByRole('button', { name: 'Look inside' }).click()
  await sheet.getByRole('button', { name: 'Open it in the preview...' }).click()
  await sheet.getByRole('button', { name: 'Yes, replace the data of the preview' }).click()
  await page.getByText(/is open in the preview\. Reload the preview/).waitFor()
  assert.equal(await state(), broken)
  assert.equal(kept().length, 2)
  await page.getByRole('button', { name: 'Look inside' }).first().click()
  await sheet.getByRole('button', { name: 'Open it in the preview...' }).click()
  await sheet.getByRole('button', { name: 'Yes, replace the data of the preview' }).click()
  await page.getByText(/is open in the preview\. Reload the preview/).waitFor()
  assert.equal(await state(), was)
  // Whoever was signed in signs in again.
  await press('Preview')
  await page.frames().find(f => f.url().includes('/preview/')).evaluate(() => location.reload())
  await app.getByLabel('Email').waitFor()
  assert.equal(await app.getByText('Signed in as sam@example.com').count(), 0, 'a session outlived the backup')
  await press('More'); await press('Database')
  console.log('ok  a backup goes out, wrong ones are refused, and one comes back after a backup of what was there')

  await press('Secrets')
  await page.getByText('Sent only to weather.example.com').waitFor()
  await press('Add')
  await page.getByLabel('Paste the key').fill('a-weather-key')
  await press('Save')
  await page.locator('.set').waitFor()
  assert.ok(!(await page.content()).includes('a-weather-key'))
  await shot('panel-secrets')
  console.log('ok  uploads are shown, and a key is set without coming back')
} catch (error) { await page.screenshot({ path: '/tmp/panels-failed.png' }).catch(() => {}); throw error } finally { await cleanUp(home, [server], browser, model) }
