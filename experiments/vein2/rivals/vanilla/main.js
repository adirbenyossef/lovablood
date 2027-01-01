// By hand, as directly as the browser allows: a template that is cloned, a reference to each row, one listener.
import { row, N, BAR } from '../model.js'
const app = document.getElementById('app')
app.innerHTML = `<main class="page"><h1>Orders</h1><div class="bar">${BAR.map(([k, l]) => `<button type="button" data-key="${k}">${l}</button>`).join('')}<input type="text" data-key="find" placeholder="Find" aria-label="Find"></div><p data-key="count">0 orders</p><table class="orders"><tbody></tbody></table></main>`
const t = document.createElement('template'); t.innerHTML = '<tr><td> </td><td> </td><td> </td><td> </td><td> </td><td><button type="button">Delete</button></td></tr>'
const proto = t.content.firstChild, count = app.querySelector('[data-key=count]'), body = app.querySelector('tbody')
let rows = [], next = 0, find = ''
const make = r => { const e = proto.cloneNode(true); let c = e.firstChild; for (const v of [r.id, r.customer, r.show, r.seat, r.cents]) { c.firstChild.data = v; c = c.nextSibling } if (!r.paid) e.className = 'open'; r.e = e; e.row = r; return e }
const fits = r => !find || r.customer.includes(find), total = () => { count.textContent = `${rows.length} orders` }
const all = () => { const f = document.createDocumentFragment(); for (const r of rows) if (fits(r)) f.append(r.e ?? make(r)); body.replaceChildren(f) }
const on = {
  fill() { rows = Array.from({ length: N }, (_, i) => row(i)); next = N; all(); total() },
  insert() { const r = row(next++); rows.unshift(r); if (fits(r)) body.prepend(make(r)); total() },
  reverse() { rows.reverse(); all() },
  swap() { const a = 1, b = rows.length - 2, x = rows[a], y = rows[b]; rows[a] = y; rows[b] = x; const after = y.e.nextSibling; body.insertBefore(y.e, x.e); body.insertBefore(x.e, after) },
  cell() { const r = rows[rows.length >> 1]; r.cents++; r.e.children[4].firstChild.data = r.cents },
  clear() { rows = []; body.textContent = ''; total() },
}
app.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.key; if (k) on[k](); else { const tr = b.closest('tr'); rows = rows.filter(r => r !== tr.row); tr.remove(); total() } })
app.querySelector('input').addEventListener('input', e => { find = e.target.value; for (const r of rows) r.e ??= make(r); all() })
