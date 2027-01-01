// Loads the rest of Vein when someone is about to use the page, and keeps what they do until then.
(() => {
  const root = document.getElementById('app'), here = document.currentScript.src, kept = window.vein = []
  let asked = false
  const load = () => { if (!asked) { asked = true; import(new URL('host.js', here)) } }
  const keep = (kind, e, text) => { if (window.vein) { window.vein.push([kind, e, text]); load() } }
  root.addEventListener('click', e => { const b = e.target.closest('[data-click]:enabled'); if (b && !kept.some(k => k[1] === b)) keep(0, b) })
  root.addEventListener('input', e => { const f = e.target; if (f.dataset.input !== undefined) { const old = kept.findIndex(k => k[1] === f); if (old >= 0) kept.splice(old, 1); keep(1, f, f.value) } })
  root.addEventListener('submit', e => { if (window.vein) { e.preventDefault(); keep(2, e.target) } })
  for (const what of ['pointerover', 'pointerdown', 'focusin', 'keydown']) addEventListener(what, load, { once: true, passive: true })
  // What people did while even this was on its way.
  for (const f of root.querySelectorAll('input[data-input], textarea[data-input]')) if (f.type !== 'file' && f.value !== f.defaultValue) keep(1, f, f.value)
  if (root.dataset.now !== undefined) load()
})()
