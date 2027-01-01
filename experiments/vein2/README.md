# Vein 2: disposable prototypes and a benchmark

Research, not a product. Nothing outside of this folder changes, and no app uses it. Reports: [round one](https://claude.ai/artifact/EYq9szjeD2dwTYLNdVcYoP), [round two](https://claude.ai/artifact/Hw8z3UVT12fqvu3i93hLA6). Measured on 1 January 2027 at Lovablood `b1df991`, Blood 0.0.30, blood-web `8c85c3e`.

| Folder | What it holds |
| --- | --- |
| `runtimes/` | What each version replaces in `vein/` and `starter/web/`. `now`: nothing. `quick`: a better `morph` in `host.js`. `tape`: Blood compares two drawings and sends binary steps. `parts`: the same with `v.part`. `now-marks`: today's host with times for each phase |
| `veinc/` | Round two: reads an app with Blood's parser and works out what each message changes and what each element reads |
| `runtimes/compiled/` | Round two: the Vein that `veinc` writes for. `boot.js` lets a page go on from the server's HTML, `live.js` takes over an edit. `now-rows`: today's Vein with `v.rows`. `compiled-model`: only to measure the model as JSON |
| `pack.mjs` | Round two: one folder with the whole published app and its manifest |
| `apps/` | A table of 10,000 rows, the same table with 50 rows drawn, and pages made by chance |
| `rivals/` | The same table on blood-web (twice), Solid, Svelte and plain JavaScript |
| `bench/` | The harness |
| `results/` | Every sample, one line of JSON for each run |

## Set up

Blood 0.0.30 from `scripts/install-blood.sh`, clang, `wasm-ld`, Node 22 with Playwright, `brotli`. The paths of Playwright (`/opt/node22`), Firefox (`/tmp/browsers/ff`) and WebKitGTK's MiniBrowser in `bench/run.mjs` are those of the machine that measured: change them for yours.

"Where's the Sun?" is not copied here. Unpack its ZIP from `experiments/fleam/` and set `SUN` to its `app` folder. `build.sh` points it to a stand-in with made-up weather, so no service is asked.

`rivals/build.mjs` builds Solid, Svelte and plain JavaScript in `/tmp/rivals` after `npm ci --ignore-scripts` there. `rivals/blood.sh` builds the two on blood-web from a clone (`BW`). It adds two lines to that clone's workspace.

## Measure

Run one thing at a time, on a machine that does nothing else.

```sh
sh build.sh table now; sh build.sh table tape; sh build.sh table parts
PASSES=3 TAG=chromium EXTRA='&warm=1' node bench/run.mjs chromium table 5 now tape parts
node bench/show.mjs results/chromium-table.jsonl paint   # or script, or layout
```

| Command | What it says |
| --- | --- |
| `node bench/phases.mjs table now-marks 3` | Where the time of an event goes, calls into WebAssembly, DOM changes |
| `node bench/cost.mjs table 3 now tape` | Main thread, garbage collection, memory |
| `node bench/start.mjs 15 tip-now tip-tape` | Cold and warm start |
| `node bench/studio.mjs REPO 120` | A session of the studio, with a scripted model |
| `sh bench/compile.sh tip now` | Build times |
| `sh bench/sizes.sh FILE...` | Raw, gzip and Brotli |
| `node bench/early.mjs now tape` | What happens to text typed before the app has loaded |
| `node bench/caret.mjs now tape` | Caret, composed text, focus |

The `-cv` versions are copies of a build whose style sheet ends with:

```css
.orders, .orders tbody { display: block }
.orders tr { display: grid; grid-template-columns: 6rem 12rem 10rem 5rem 5rem 6rem; content-visibility: auto; contain-intrinsic-size: auto 30px }
```

## Is it still right?

`sh whole.sh COPY` puts `tape` into a clone of the whole repository and builds it, so that Lovablood's own tests run on it. `node bench/fuzz.mjs chromium tape 600 1` compares pages made by chance with today's Vein. `node bench/hostile.mjs tape 200` damages the steps on their way to the page.

## Known to be missing in `tape`

Numbers of removed elements are not given back. `parts` can't nest, and each part draws exactly one element. Neither was tried in Safari, on a phone or with a screen reader.

## Round two

`veinc` uses the compiler's own parser, so it is built inside a clone of Blood at tag v0.0.30: copy `veinc/` to `apps/veinc/` there, and run `blood build --dev veinc.main -o /tmp/veinc` in the clone.

```sh
sh build.sh tip compiled; node pack.mjs tip-compiled   # out/pack-tip
TAG=p2-chromium PASSES=2 node bench/run.mjs chromium table 10 tape parts compiled vanilla
python3 bench/sum.py results/p2-chromium-table.jsonl   # s: script, p: to paint, median/95th percentile
node bench/load.mjs 7                                  # visits over a slow line. SHAPE=slow and ONLY=tip,static take a part
python3 bench/edit.py 5; node bench/live.mjs           # one edit: what is built again, and an open page that takes it over
sh bench/final.sh                                      # every check, three at a time, in about a minute; then: node bench/hostile.mjs compiled 150
```

Results: `results/p2-*`, `results/load/`, `results/final/`, `results/edit.md`, `results/live.md`. `results/before-fix/` is the table before elements were found through the index first.

Known: pages load their code on the first press, which is too late on a slow line. The landing page's source can't be read. Apps inside the studio's preview ran on today's Vein. No real Safari, phone or screen reader.
