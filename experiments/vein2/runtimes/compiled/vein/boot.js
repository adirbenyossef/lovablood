// Loads the rest of Vein when someone is about to use the page, and keeps what they do until then.
(() => {
  const root = document.getElementById('app'), here = document.currentScript.src, kept = window.vein = [], AGAIN = 'vein-again'
  const way = e => { const out = []; for (; e && e !== root; e = e.parentElement) if (e.dataset.key !== undefined) out.push(e.dataset.key); return out.reverse() }
  let asked = false
  const load = () => {
    if (asked) return
    asked = true
    // The files of this page are gone, because a newer version was published. The new page gets what was typed, but never a password.
    import(new URL('host.js', here)).catch(() => {
      if (sessionStorage.getItem(AGAIN)) return
      sessionStorage.setItem(AGAIN, JSON.stringify(kept.filter(k => k[0] === 1 && k[1].type !== 'password').map(k => [way(k[1]), k[2]])))
      location.reload()
    })
  }
  const keep = (kind, e, text) => { if (window.vein) { window.vein.push([kind, e, text]); load() } }
  root.addEventListener('click', e => { const b = e.target.closest('[data-click]:enabled'); if (b && !kept.some(k => k[1] === b)) keep(0, b) })
  root.addEventListener('input', e => { const f = e.target; if (f.dataset.input !== undefined) { const old = kept.findIndex(k => k[1] === f); if (old >= 0) kept.splice(old, 1); keep(1, f, f.value) } })
  root.addEventListener('submit', e => { if (window.vein) { e.preventDefault(); keep(2, e.target) } })
  for (const what of ['pointerdown', 'focusin', 'keydown']) addEventListener(what, load, { once: true, passive: true })
  root.addEventListener('scroll', load, { once: true, capture: true, passive: true })
  // The browser also reports a pointer that rests where the page appears. Only one that moves is about to do something.
  let from = null
  addEventListener('pointermove', function moved(e) { const at = e.clientX + ' ' + e.clientY; if (from !== null && from !== at) { removeEventListener('pointermove', moved); load() } from = at }, { passive: true })
  try {
    for (const [keys, text] of JSON.parse(sessionStorage.getItem(AGAIN) ?? '[]')) {
      let e = root
      for (const key of keys) e = e && [...e.querySelectorAll('[data-key]')].find(x => x.dataset.key === key)
      if (e && 'value' in e) e.value = text
    }
    sessionStorage.removeItem(AGAIN)
    if (JSON.parse(root.dataset.kept ?? '[]').some(name => localStorage.getItem('vein:' + name) !== null)) load()
  } catch {}
  // What people did while even this was on its way.
  for (const f of root.querySelectorAll('input[data-input], textarea[data-input]')) if (f.type !== 'file' && f.value !== f.defaultValue) keep(1, f, f.value)
  if (root.dataset.now !== undefined) load()
})()
