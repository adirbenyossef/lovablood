// Uses the interface in a real browser, from the first screen to a running, edited app.
//   node tests/browser.mjs [FOLDER FOR SCREENSHOTS]
// In the Lab: after every change
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanUp, freePort } from './suite.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'lovablood-browser-'))
// Browsers refuse 5060 and 5061.
const port = await freePort()
const server = spawn(join(root, 'dist/lovablood'), [String(port)], { env: { ...process.env, LOVABLOOD_HOME: join(home, 'projects'), XDG_CONFIG_HOME: home, ANTHROPIC_API_KEY: '' }, stdio: ['ignore', 'ignore', 'inherit'] })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, deviceScaleFactor: shots ? 2 : 1 })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
const shot = async name => shots && page.screenshot({ path: join(shots, name + '.png') })
const ok = name => console.log('ok  ' + name)
try {
  await new Promise(r => setTimeout(r, 400))
  await page.goto(`http://localhost:${port}`)
  await page.getByRole('button', { name: 'An example' }).waitFor()
  await shot('home')
  await page.getByRole('button', { name: 'Models' }).click()
  await page.getByLabel('Search models and providers').waitFor()
  await shot('models')
  await page.getByRole('button', { name: 'New', exact: true }).click()
  ok('the first screen and the page for the models')

  const began = Date.now()
  await page.getByRole('button', { name: 'An example' }).click()
  const app = page.frameLocator('iframe')
  await page.locator('.vial').waitFor()
  await page.waitForTimeout(3500)
  await shot('building')
  await app.getByText("Can't decide?").waitFor()
  ok(`the example was checked, tested, built and drawn in ${((Date.now() - began) / 1000).toFixed(1)} s`)

  await page.getByText('settle any choice', { exact: false }).first().waitFor()
  await app.getByRole('button', { name: 'Try it with dinner' }).click()
  await app.getByLabel('Add an option').fill('Sushi')
  await app.getByLabel('Add an option').press('Enter')
  assert.equal(await app.locator('.options li').count(), 6)
  await shot('workspace')
  await page.getByRole('button', { name: 'Wrote 3 files, every check passed' }).click()
  await page.getByText('Tests: passed').waitFor()
  await shot('timeline')
  await page.getByRole('button', { name: 'Changes', exact: true }).click()
  await page.locator('.diff .add').first().waitFor()
  await page.getByRole('button', { name: 'Back to preview' }).click()
  await app.getByText("Can't decide?").waitFor()
  await app.getByRole('button', { name: 'Settle it' }).click()
  await shot('duel')
  while (await app.locator('.fighter').count()) await app.locator('.fighter').first().click()
  await app.getByText('The winner').waitFor()
  assert.equal(await app.locator('.ranking li').count(), 5)
  await app.getByRole('button', { name: 'New question' }).click()
  ok('the app works in the preview')

  await app.locator('h1[data-veintap]').waitFor()
  await page.getByRole('button', { name: 'More options', exact: true }).click()
  await page.getByRole('button', { name: 'Point at something in the app' }).click()
  // Veintap lies over the app while it is on.
  await app.getByRole('button', { name: 'Stop picking' }).waitFor()
  await app.getByText("Can't decide?").click({ force: true })
  await page.locator('.picked .what', { hasText: 'title' }).waitFor()
  assert.equal(await page.getByText('app/app.blood:').count(), 0, 'the code is on the screen before anyone opened it')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('New text').fill('Still can\'t decide?')
  await shot('select')
  await page.getByRole('button', { name: 'Change text' }).click()
  await app.getByText("Still can't decide?").waitFor()
  ok('a text was changed by pointing at it')

  await page.getByRole('button', { name: 'History' }).click()
  await page.getByRole('button', { name: 'Changes', exact: true }).first().click()
  await page.locator('.diff .add').first().waitFor()
  await shot('history')
  await page.getByRole('button', { name: 'Code' }).click()
  await page.getByRole('button', { name: 'app.blood', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.source')?.value.includes('namespace app'))
  await shot('code')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await page.getByRole('button', { name: /switch to tablet/ }).click()
  await page.getByRole('button', { name: /switch to phone/ }).click()
  await shot('phone-preview')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Share' }).click()
  await page.getByRole('button', { name: 'Download the project' }).click()
  assert.equal((await download).suggestedFilename(), 'duel.tar.gz')
  await page.getByRole('button', { name: 'Done' }).click()
  ok('history, code and export')

  // Another page, such as a second copy on the next port, can't show the studio in a frame.
  const other = await browser.newPage()
  const refused = other.waitForEvent('console', m => /frame-ancestors/.test(m.text()))
  await other.setContent(`<iframe src="http://localhost:${port}/"></iframe>`)
  await refused
  assert.equal(await other.frameLocator('iframe').getByRole('button').count(), 0)
  await other.close()
  ok('the studio refuses to be framed')

  await page.reload()
  await app.getByText("Still can't decide?").waitFor()
  await page.setViewportSize({ width: 390, height: 800 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the workspace is wider than a phone')
  await shot('small')
  await page.getByRole('button', { name: 'Show or hide the sidebar' }).click()
  await page.locator('[data-key=brand]').click()
  await page.getByRole('button', { name: 'Duel', exact: true }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the first screen is wider than a phone')
  for (const [width, height] of [[1920, 1035], [1440, 900], [1280, 720], [1360, 850]]) {
    await page.setViewportSize({ width, height })
    const over = await page.locator('.home').evaluate(n => n.scrollHeight - n.clientHeight)
    const ways = await page.locator('.tray .start').evaluateAll(all => all.map(n => Math.round(n.getBoundingClientRect().top)))
    assert.ok(ways.length >= 3 && new Set(ways).size === 1, `the ways to start take two lines at ${width}`)
    assert.ok(over <= 0, `the first screen and a row of projects are ${over} pixels too high for ${width} x ${height}`)
  }
  await page.emulateMedia({ colorScheme: 'dark' })
  await shot('home-dark')
  await page.locator('.project').click()
  await app.getByText("Still can't decide?").waitFor()
  await shot('workspace-dark')
  assert.deepEqual(errors, [])
  ok('reload, small screens and no errors in the console')
} catch (e) {
  await page.screenshot({ path: '/tmp/failed.png' }).catch(() => {}); console.log(errors); throw e
} finally { await cleanUp(home, [server], browser) }
