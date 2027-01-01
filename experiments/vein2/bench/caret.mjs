// node caret.mjs NAME...: typing in the middle of a field, and a composed character (IME) while the page is drawn again, in Chromium.
import { createRequire } from 'node:module'
import { serve } from './server.mjs'
const { origin } = await serve(), b = await createRequire('/opt/node22/lib/node_modules/')('playwright').chromium.launch()
for (const name of process.argv.slice(2)) {
  const p = await b.newPage(), cdp = await p.context().newCDPSession(p), at = () => p.evaluate(() => { const e = document.activeElement; return [e.value, e.selectionStart, e.selectionEnd, document.querySelector('[data-key=count]').textContent].join(' | ') })
  await p.goto(`${origin}/out/table-${name}/?bare`); await p.waitForFunction(() => globalThis.__ready); await p.click('[data-key=fill]')
  await p.click('[data-key=find]'); await p.keyboard.type('Gce'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.keyboard.type('ra'); const middle = await at()
  await p.fill('[data-key=find]', ''); await cdp.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 }); const one = await at()
  await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 }); const two = await at(); await cdp.send('Input.insertText', { text: '日本' }); const done = await at()
  await p.fill('[data-key=find]', ''); await p.locator('.orders button').nth(3).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300); const focus = await p.evaluate(() => document.activeElement.closest('tr')?.cells[0].textContent ?? document.activeElement.tagName)
  console.log(`${name}\n  middle: ${middle}\n  composing: ${one} ; ${two} ; ${done}\n  focus after deleting its own row: ${focus}`); await p.close()
}
process.exit(0)
