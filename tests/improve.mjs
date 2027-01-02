// "Improve" in the box, and in a project under its +: a few words become a full request in the box, with the model that is chosen,
// and nothing is built before the person sends it. The model is scripted, and `claude` is a stand-in.
//   node tests/improve.mjs [FOLDER FOR SCREENSHOTS]
// In the Lab: after a change to cli/improve, cli/claude_code, cli/provider, prompts/improve.md, studio/improve, studio/screens
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeModel } from './fake_model.mjs'
import { chooseModel, cleanUp, freePort, toolchain } from './suite.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const root = new URL('..', import.meta.url).pathname
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const home = mkdtempSync(join(tmpdir(), 'lovablood-improve-'))
const ROUGH = 'coffee timer for pour over'
const BETTER = `A pour-over coffee timer for one person who is brewing at the counter.

I type how many grams of coffee I use. The app shows the water I need at 16 grams for each gram of coffee, and splits it into a first pour and three more. When I press Start, it walks me through each pour with a countdown and the weight the scale should show.

- The first pour is twice the weight of the coffee and lasts 45 seconds.
- I can pause, go on, and start over.
- My last amount of coffee is still there after a reload.
- An amount of zero, or no number, says what to type and doesn't start.

The countdown is large enough to read from across the kitchen.

Done when:
- 20 grams of coffee gives 320 grams of water.
- The first pour for 20 grams ends at 40 grams.
- Pausing stops the countdown, and going on continues from there.`
const AGAIN = 'A pour-over timer with one large countdown.'
const bin = join(home, 'bin')
mkdirSync(bin)
writeFileSync(join(home, 'answer.jsonl'), JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'A timer that Claude Code described.', session_id: 's1', usage: {} }))
writeFileSync(join(bin, 'claude'), `#!/bin/sh
H='${home}'
case "$1 $2" in
  "auth status") echo '{"loggedIn": true}' ;;
  *) [ -n "$ANTHROPIC_API_KEY" ] && touch $H/leaked; printf '%s\\n' "$@" > $H/arguments; pwd > $H/folder; while [ $# -gt 0 ]; do [ "$1" = --system-prompt-file ] && cp "$2" $H/system; shift; done; cat > $H/request; cat $H/answer.jsonl ;;
esac
`, { mode: 0o755 })
const model = await fakeModel([
  { wait: shots ? 1500 : 500, text: BETTER }, { text: AGAIN }, { wait: 1500, text: 'TOO LATE' }, { wait: 1500, text: 'TOO LATE' },
  { status: 400, message: 'this key was refused' }, { text: '<think>Hm.</think>\n' + AGAIN }, { text: 'Here is the plan.' },
])
const port = await freePort()
const at = `http://localhost:${port}`
const server = spawn(join(root, 'dist/lovablood'), [String(port)], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: home, LOVABLOOD_HOME: join(home, 'projects'), XDG_CONFIG_HOME: join(home, 'config'), LOVABLOOD_TOOLCHAIN: toolchain, ANTHROPIC_API_KEY: 'made-up', OPENAI_API_KEY: 'made-up', LOVABLOOD_ANTHROPIC_URL: model.url, LOVABLOOD_OPENAI_URL: model.url }, stdio: ['ignore', 'ignore', 'inherit'] })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
// The text comes in with a short movement, which a picture shouldn't catch halfway.
const shot = async name => { if (shots) { await page.waitForTimeout(1100); await page.screenshot({ path: join(shots, name + '.png') }) } }
const press = name => page.getByRole('button', { name, exact: true }).click()
const draft = page.locator('[data-key=draft]')
const improve = page.getByRole('button', { name: 'Improve my request' })
// In a project it is in the menu of the +, which closes again when it is pressed.
const open = async () => { if (!await improve.count()) await press('More options'); await improve.waitFor() }
const go = async () => { await open(); await improve.click() }
const line = page.locator('[data-key=improve-said]')
const said = text => page.waitForFunction(t => document.querySelector('[data-key=improve-said]').textContent === t, text)
const holds = text => page.waitForFunction(t => document.querySelector('[data-key=draft]').value === t, text)
const asks = async n => { for (let i = 0; i < 100 && model.seen.length < n; i++) await new Promise(r => setTimeout(r, 50)); assert.equal(model.seen.length, n) }
const post = (body, headers = { 'x-lovablood': '1' }) => fetch(at + '/api/improve', { method: 'POST', headers, body: JSON.stringify(body) })
const projects = async () => (await (await fetch(at + '/api/home')).json()).projects
try {
  for (let i = 0; i < 50; i++) { try { await fetch(at + '/api/home'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
  assert.equal((await post({ text: 'x', provider: 'anthropic', model: 'm' }, {})).status, 403, 'another site could spend tokens')
  assert.equal((await post({ text: ' ', provider: 'anthropic', model: 'm' })).status, 409)
  assert.equal((await post({ text: 'x'.repeat(13000), provider: 'anthropic', model: 'm' })).status, 409)
  assert.match(await (await post({ text: 'x', provider: 'gemini', model: 'm' })).text(), /needs a key/)
  assert.equal(model.seen.length, 0)
  console.log('ok  other sites, empty and endless texts, and a provider without a key are refused before anyone is asked')

  await page.goto(at)
  await chooseModel(page, 'Anthropic', 'claude-opus-5-6')
  await shot('1-empty')
  await improve.click()
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'draft', 'without words it does not lead to the box')
  assert.equal(model.seen.length, 0, 'it asked for nothing')
  const wand = () => improve.evaluate(b => { const s = getComputedStyle(b); return [b.className, s.color, s.backgroundColor + s.backgroundImage].join(' ') })
  // Its circle stays round, beside the clip, with the picture in its middle.
  const sits = async when => {
    const [round, gap, off] = await improve.evaluate(b => {
      const r = b.getBoundingClientRect(), i = b.querySelector('.i').getBoundingClientRect(), clip = document.querySelector('.round.attach').getBoundingClientRect()
      return [Math.abs(r.width - r.height), r.left - clip.right, Math.hypot(r.left + r.width / 2 - i.left - i.width / 2, r.top + r.height / 2 - i.top - i.height / 2)]
    })
    assert.ok(round < 1 && off < 1 && gap >= 0 && gap < 12, `${when}, the wand is out of shape by ${round}, off its middle by ${off} and ${gap} from the clip`)
  }
  await page.mouse.move(5, 5)
  const looks = [await wand()]
  await draft.fill(ROUGH)
  await page.waitForTimeout(600); looks.push(await wand()); await sits('with words')
  await shot('2-words')
  if (shots) { await improve.hover(); await shot('2-words-hover'); await page.mouse.move(5, 5) }
  // How the box looks in each frame, from the press to the new text.
  const frames = page.evaluate(() => new Promise(done => {
    const all = [], area = document.querySelector('[data-key=draft]'), from = performance.now()
    let came = 0
    const look = () => {
      const line = document.querySelector('.improve-line'), now = performance.now()
      if (line.matches('.came')) came ||= now
      all.push({ now, came: !!came, box: area.closest('form').offsetHeight, bones: +getComputedStyle(document.querySelector('.bones')).opacity, words: getComputedStyle(area).color })
      if (came && now - came > 1300 || now - from > 15000) done(all); else requestAnimationFrame(look)
    }
    look()
  }))
  await open(); await improve.focus(); await page.keyboard.press('Enter')
  await said('Anthropic is filling in the details...')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'improve', 'the keyboard lost its place')
  await shot('3-working')
  await holds(BETTER)
  await said('Improved by Anthropic. Change what you like.')
  assert.equal(await page.locator('.tips[data-shown]').count(), 0, 'a name lies over the text')
  const way = await frames, heights = way.map(f => f.box), jumps = heights.slice(1).map((h, i) => h - heights[i])
  assert.ok(way.some(f => !f.came && f.bones === 1 && f.words === 'rgba(0, 0, 0, 0)'), 'no grey lines in the place of the words')
  assert.equal(way.at(-1).bones, 0, 'the grey lines stay')
  assert.ok(way.some(f => f.came && f.bones > 0 && f.bones < 1), 'the grey lines go at once')
  assert.ok(jumps.every(j => j >= -1), 'the box gets smaller on the way')
  const low = heights[0], high = heights.at(-1)
  // By the time between two frames: a busy computer leaves frames out, and that isn't a jump.
  const fast = jumps.some((j, i) => j > 20 + 3 * (way[i + 1].now - way[i].now))
  assert.ok(new Set(heights.filter(h => h > low + 5 && h < high - 5)).size > 3 && !fast, `the box jumps: ${[...new Set(heights)]}`)
  const box = await line.boundingBox()
  assert.ok(box.width <= 1 && box.height <= 1, 'who improved it is written in the box')
  await shot('4-improved')
  looks.push(await wand()); await sits('with the improved text')
  assert.equal(new Set(looks).size, 3, `the wand looks the same when it is ready or used: ${looks}`)
  const first = model.seen[0].body
  assert.ok(!('tools' in first) && first.system === readFileSync(join(root, 'prompts/improve.md'), 'utf8'))
  assert.match(JSON.stringify(first.messages), /builds the app right away.*<request>/)
  assert.ok(JSON.stringify(first.messages).includes(ROUGH))
  assert.deepEqual(await projects(), [], 'improving made a project')
  console.log('ok  the chosen model gets the instructions and no tools, and its text waits in the box')

  // The box glides to the height of the other text, both ways.
  const glides = name => page.getByRole('button', { name, exact: true }).evaluate(b => new Promise(done => {
    const all = [], from = performance.now(), look = () => { all.push(document.querySelector('.composer').offsetHeight); performance.now() - from < 900 ? requestAnimationFrame(look) : done(all) }
    look(); b.click()
  })).then(all => {
    const low = Math.min(all[0], all.at(-1)), high = Math.max(all[0], all.at(-1)), way = Math.sign(all.at(-1) - all[0])
    assert.ok(high - low > 100 && all.every((h, i) => !i || (h - all[i - 1]) * way >= -1), `${name}: the box goes back on the way`)
    assert.ok(new Set(all.filter(h => h > low + 5 && h < high - 5)).size > 5, `${name}: the box jumps`)
  })
  // Without a graphics card the ink behind it takes a third of the frames, and this is about the box.
  const still = await page.addStyleTag({ content: '.sky { display: none }' })
  await glides('My words'); await holds(ROUGH)
  await shot('5-my-words')
  await glides('Improved'); await holds(BETTER)
  await still.evaluate(n => n.remove())
  await draft.press('Control+End'); await draft.pressSequentially(' Yes.')
  await press('My words'); await holds(ROUGH)
  await press('Improved'); await holds(BETTER + ' Yes.')
  await press('My words')
  await go(); await holds(AGAIN)
  assert.ok(JSON.stringify(model.seen[1].body.messages).includes(ROUGH))
  console.log('ok  both texts stay one press apart, with what was changed in them')

  for (const shown of ['My words', 'Improved']) {
    await press(shown)
    const kept = await draft.inputValue()
    await draft.press('Control+A'); await draft.press('Backspace')
    assert.equal(await page.locator('[data-key=improve-which]').count(), 0, `"${shown}" was deleted, and both texts are still offered`)
    assert.equal((await line.textContent()).trim(), '')
    assert.ok(!/wand-lit/.test(await improve.getAttribute('class')))
    await draft.pressSequentially('x'); await page.locator('.improve.wand-lit').waitFor()
    model.script.unshift({ text: AGAIN }); await draft.fill(kept); await go(); await holds(AGAIN)
  }
  await draft.press('Control+A'); await draft.pressSequentially('Something else')
  assert.equal(await page.locator('[data-key=improve-which]').count(), 0, 'words written over the improved ones count as improved')
  model.script.unshift({ text: AGAIN }); await go(); await holds(AGAIN)
  model.seen.splice(2)
  console.log('ok  deleting either text, or writing over it, begins anew')

  await go(); await asks(3)
  await press('Stop improving')
  await holds(AGAIN)
  await go(); await asks(4)
  await draft.fill('something else')
  await page.waitForTimeout(1800)
  assert.equal(await draft.inputValue(), 'something else', 'a late answer took the place of typed words')
  assert.equal(await page.getByRole('button', { name: 'Stop improving' }).count(), 0)
  await go()
  await page.getByText('this key was refused').waitFor()
  assert.equal(await draft.inputValue(), 'something else')
  await shot('6-failed')
  console.log('ok  stopping, typing and a failure leave the words alone')

  await draft.fill('')
  assert.equal((await line.textContent()).trim(), '')
  await chooseModel(page, 'OpenAI', 'gpt-x')
  await press('Build'); await page.locator('[data-key=mode-plan]').click()
  await draft.fill(ROUGH)
  await go(); await holds(AGAIN)
  const chat = model.seen[5].body
  assert.ok(!('tools' in chat) && chat.model === 'gpt-x' && chat.messages[0].role === 'system')
  assert.match(chat.messages[1].content, /first answers with a plan/)
  await press('Plan'); await page.locator('[data-key=mode-chat]').click()
  assert.equal(await improve.count(), 0, 'a question has nothing to improve')
  await press('Chat'); await page.locator('[data-key=mode-plan]').click()
  await press('Build it')
  await page.getByText('Here is the plan.').waitFor()
  assert.ok(JSON.stringify(model.seen[6].body.messages).includes(AGAIN), 'the agent got other words than the box held')
  assert.equal((await projects()).length, 1)
  console.log('ok  the common format works too, and what the box holds is what the agent in the new project gets')

  await page.getByRole('button', { name: 'Send', exact: true }).waitFor()
  model.script.push({ text: 'Make the countdown twice as large.' })
  await draft.fill('make it bigger')
  await go(); await holds('Make the countdown twice as large.')
  const change = model.seen[7].body.messages[1].content
  assert.match(change, /The app is there already/); assert.ok(change.includes('<before>') && change.includes('make it bigger'))
  await shot('8-in-a-project')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'plus', 'the keyboard is not back on the +')
  await press('My words'); await holds('make it bigger')
  await draft.fill('')
  console.log('ok  a change in a project is improved too, with what was asked before')

  await press('Show or hide the sidebar'); await press('Lovablood home')
  await chooseModel(page, 'Claude Code', 'opus')
  await draft.fill('/help me time @coffee')
  await go(); await holds('A timer that Claude Code described.')
  const args = readFileSync(join(home, 'arguments'), 'utf8')
  assert.match(args, /--tools\n\n/); assert.match(args, /--max-turns\n1\n/); assert.match(args, /--no-session-persistence/)
  assert.ok(!args.includes('mcp__lovablood') && !args.includes('coffee'))
  assert.equal(readFileSync(join(home, 'system'), 'utf8'), readFileSync(join(root, 'prompts/improve.md'), 'utf8'))
  const sent = JSON.parse(readFileSync(join(home, 'request'), 'utf8'))
  assert.ok(sent.client_composed && sent.message.content.includes('/help me time @coffee'))
  assert.ok(!existsSync(join(home, 'leaked')), 'the key would have been billed')
  assert.ok(!existsSync(readFileSync(join(home, 'folder'), 'utf8').trim()), 'the temporary folder stayed')
  console.log('ok  Claude Code does it with the person\'s own plan, without tools, and leaves nothing behind')

  await page.emulateMedia({ colorScheme: 'dark' })
  await shot('7-dark')
  assert.deepEqual(errors, [])
} finally { await cleanUp(home, [server], browser, model) }
