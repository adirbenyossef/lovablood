<script>
  import { row, N, BAR } from '../model.js'
  import { flushSync } from 'svelte'
  let rows = $state([]), find = $state(''), next = 0
  const shown = $derived(find ? rows.filter(r => r.customer.includes(find)) : rows)
  const on = {
    fill() { rows = Array.from({ length: N }, (_, i) => row(i)); next = N }, insert() { rows = [row(next++), ...rows] }, reverse() { rows = [...rows].reverse() },
    swap() { const c = [...rows], n = c.length; [c[1], c[n - 2]] = [c[n - 2], c[1]]; rows = c }, cell() { rows[rows.length >> 1].cents++ }, clear() { rows = [] },
  }
</script>
<main class="page"><h1>Orders</h1><div class="bar">{#each BAR as [k, l]}<button type="button" data-key={k} onclick={() => flushSync(on[k])}>{l}</button>{/each}<input type="text" data-key="find" placeholder="Find" aria-label="Find" value={find} oninput={e => { const v = e.currentTarget.value; flushSync(() => { find = v }) }}></div>
<p data-key="count">{rows.length} orders</p><table class="orders"><tbody>{#each shown as r (r.id)}<tr class={r.paid ? '' : 'open'}><td>{r.id}</td><td>{r.customer}</td><td>{r.show}</td><td>{r.seat}</td><td>{r.cents}</td><td><button type="button" onclick={() => flushSync(() => { rows = rows.filter(x => x.id !== r.id) })}>Delete</button></td></tr>{/each}</tbody></table></main>
