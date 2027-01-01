import { render } from 'solid-js/web'
import { For, createMemo } from 'solid-js'
import { createStore, produce, reconcile } from 'solid-js/store'
import { row, N, BAR } from '../model.js'
function App() {
  const [s, set] = createStore({ rows: [], find: '' }); let next = 0
  const shown = createMemo(() => s.find ? s.rows.filter(r => r.customer.includes(s.find)) : s.rows.slice())
  const on = {
    fill() { set('rows', Array.from({ length: N }, (_, i) => row(i))); next = N }, insert() { set('rows', r => [row(next++), ...r]) },
    reverse() { set('rows', r => [...r].reverse()) }, swap() { set('rows', r => { const c = [...r]; [c[1], c[c.length - 2]] = [c[c.length - 2], c[1]]; return c }) },
    cell() { set('rows', s.rows.length >> 1, 'cents', c => c + 1) }, clear() { set('rows', []) },
  }
  return <main class="page"><h1>Orders</h1><div class="bar"><For each={BAR}>{([k, l]) => <button type="button" data-key={k} onClick={on[k]}>{l}</button>}</For>
    <input type="text" data-key="find" placeholder="Find" aria-label="Find" value={s.find} onInput={e => set('find', e.currentTarget.value)} /></div>
    <p data-key="count">{s.rows.length + ' orders'}</p><table class="orders"><tbody><For each={shown()}>{r => <tr class={r.paid ? '' : 'open'}><td>{r.id}</td><td>{r.customer}</td><td>{r.show}</td><td>{r.seat}</td><td>{r.cents}</td><td><button type="button" onClick={() => set('rows', l => l.filter(x => x.id !== r.id))}>Delete</button></td></tr>}</For></tbody></table></main>
}
render(() => <App />, document.getElementById('app'))
