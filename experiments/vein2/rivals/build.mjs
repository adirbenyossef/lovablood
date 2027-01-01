// node build.mjs: bundles the three JavaScript versions of the table into ../out/table-NAME/.
import { build } from 'vite'
import solid from 'vite-plugin-solid'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
for (const [name, entry, plugins] of [['vanilla', 'vanilla/main.js', []], ['solid', 'solid/main.jsx', [solid()]], ['svelte', 'svelte/main.js', [svelte({ configFile: false })]]]) {
  const dir = `../out/table-${name}`; mkdirSync(dir, { recursive: true })
  await build({ configFile: false, logLevel: 'warn', plugins, build: { outDir: dir, emptyOutDir: false, modulePreload: false, target: 'es2022', lib: { entry, formats: ['es'], fileName: () => 'host.js' } }, define: { 'process.env.NODE_ENV': '"production"' } })
  copyFileSync('../apps/table/style.css', `${dir}/style.css`)
  writeFileSync(`${dir}/index.html`, '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="style.css"></head><body><div id="app"></div><!--bench--></body></html>')
}
