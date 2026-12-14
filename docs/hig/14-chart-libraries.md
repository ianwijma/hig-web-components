# 14. Chart libraries

Task G29, decision P12 ([../decisions.md](../decisions.md)): look at existing chart libraries first, build our own only if none fits.
Data, 2026-12-14: versions, dates and licences from the npm registry; gzip sizes from the bundlephobia API; the rest from the docs linked in the notes. Bundlephobia sizes were not rechecked after the first pass.
**The verdict (section 6) was confirmed by the owner on 2026-12-14 (D: G29): the D3 hybrid.**

## 1. What we need

| Need | Source |
|---|---|
| Enter and value change animation through our motion map keys `enter/exit` and `state`; Reduce Motion turns movement into a fade | [registry A3](../plan/component-registry.md), Q12 |
| Our spring solver and tokens (stiffness, damping, mass, or duration plus bounce) | Q10, Q11 |
| Accent and light/dark through CSS custom properties | P13 |
| Lit and shadow DOM friendly, side-effect-free import, tree-shakeable | P5, Q24 |
| Safari 26.2, Chrome 135, Firefox 147 | Q21 |
| Apple look: rounded bars, soft grid, minimal axes, selection rule mark ([05 s4.3](05-components-controls.md)) | HIG Charts |
| A11y: label, data table fallback, keyboard per mark, audio graph if possible | HIG Charts, G14 |

## 2. Candidates

| Library | Version, latest release | Licence | Size, min+gzip | Draws as |
|---|---|---|---|---|
| Apache ECharts | 6.1.0, 2026-05-19 | Apache-2.0 | 368 kB whole package; about 157-177 kB for a line+bar suite | canvas or SVG |
| Chart.js | 4.6.3, 2026-12-06 | MIT | 74 kB whole; about 46-60 kB for a line+bar suite | canvas |
| D3 (modules) | 7.9.2, 2026-11-03 | ISC | 93 kB whole; only `d3-scale`, `d3-shape`, `d3-array` needed (a few kB each, not measured) | none (maths only) |
| Observable Plot | 0.6.19, 2026-11-05 | ISC | 127 kB whole; about 85-94 kB suite | SVG, static |
| Highcharts | 13.1.1, 2026-09-20 | **Commercial** | 102 kB core | SVG |
| uPlot | 1.6.32, 2025-03-14 | MIT | 22 kB | canvas |
| Vega-Lite | 6.5.0, 2026-10-08 | BSD-3-Clause | 90 kB, plus the Vega runtime | SVG or canvas |
| ApexCharts | 8.10.1, 2026-12-12 | **Dual: free under 2 M USD revenue, else paid** | 286 kB whole | SVG |
| Unovis | 1.8.1, 2026-11-10 | Apache-2.0 | 199 kB main entry (tree-shaken size not measured) | SVG |
| TanStack Charts (web-component adapter) | 1.5.0, 2026-11-07, package created 2026-07-29 | MIT | about 43-50 kB suite (vendor test); 69 kB whole | SVG, canvas per mark |

Sources: [npm registry](https://registry.npmjs.org/) per package; [bundlephobia API](https://bundlephobia.com/) (whole-package entry, not tree-shaken); suite figures from the [TanStack comparison page](https://github.com/TanStack/charts) (vendor numbers, TanStack's own test). Treat suite figures as rough.

## 3. Criteria per candidate

| Library | 1 Motion and our solver | 2 Apple look | 3 CSS tokens, live theme | 4 A11y | 5 Custom element fit | 7 Licence flag |
|---|---|---|---|---|---|---|
| ECharts | Animates enter and update; named easings and duration only; no spring, no Reduce Motion switch found. Own tokens: no | Rounded bars (`borderRadius`), soft grid: styled by config, not CSS. Medium | Canvas default; 6.x switches theme live without re-init ([v6 notes](https://echarts.apache.org/handbook/en/basics/release-note/v6-feature/)) but colours are JS values, not CSS vars | Auto description and decal patterns ([aria](https://echarts.apache.org/handbook/en/best-practices/aria)); no keyboard per mark, no audio found | Works in a wrapper (Lit tutorial exists); huge | ok |
| Chart.js | 31 named easings, per-property tweens, no spring, no Reduce Motion ([animations](https://www.chartjs.org/docs/latest/configuration/animations.html)). Own tokens: no | Rounded bars (`borderRadius`) ok; no selection rule mark built in | Canvas: colours are JS values, needs re-render on theme change | None built in; docs tell you to add `role=img`, label and fallback text ([a11y](https://www.chartjs.org/docs/latest/general/accessibility.html)) | Canvas in shadow DOM is fine; global registration step | ok |
| D3 modules | None built in. We run our own tokens and solver | Total control; nothing out of the box | We write SVG, so CSS vars work natively | Ours (G14) | ESM, tree-shakeable, no DOM needed for scale and shape | ok |
| Observable Plot | No animation (static SVG output) | Close in spirit (minimal, soft grid); bars rounded via `rx`; no animation | SVG, takes CSS vars | `aria-label` option only | Returns SVG element; works anywhere; no DOM at import (not tested) | ok |
| Highcharts | Animations by duration and easing; custom easing function is possible (docs not re-read; unverified). No Reduce Motion switch found | Styled mode lets CSS do everything; strongest of the classic libraries | Styled mode: CSS classes and vars, live | Best in class: keyboard, screen reader, data table, **sonification** module ([a11y](https://www.highcharts.com/docs/accessibility/accessibility-module), [sonification](https://www.highcharts.com/docs/sonification/getting-started)) | Heavy, global side effects (module loading) | **Commercial**; internal, SaaS and OEM tiers ([agreement](https://shop.highcharts.com/license)). A library that ships it is OEM |
| uPlot | None | Lines and bars only, minimal; not Apple-like by default | Canvas; separate `uPlot.min.css` must be adopted into the shadow root | None | Import is SSR-safe (guards on `window`); needs the CSS file | ok |
| Vega-Lite | Transitions only through Vega signals; no tokens | Theme config is deep, JSON; effort high | Theme JSON, not CSS vars; re-render | Alt text and ARIA descriptions generated; no keyboard per mark found | Big runtime, JSON spec style | ok |
| ApexCharts | Named easings, durations; no spring; has `respectReducedMotion` (default on, since 5.12) ([docs](https://apexcharts.com/docs/options/chart/animations/)) | Rounded bars, soft look by default. Close | SVG; theme via JS options, some CSS | Has an accessibility option (not re-verified) | Needs CSS and global state; large | **Dual licence**, 2 M USD revenue cap; OEM needed to ship it in a product ([licence](https://github.com/apexcharts/apexcharts.js/blob/main/LICENSE.md)) |
| Unovis | Animation duration per component, easing only (not re-verified in docs) | SVG, d3 based, tidy look; medium | `--vis-*` CSS variables exist in the package, dark variables included | `ariaLabel` option exists in the package; no keyboard or audio found | Framework wrappers for React, Angular, Svelte, Vue, Solid; plain TS core; no web component ([repo](https://github.com/f5/unovis)) | ok |
| TanStack Charts | Springs (stiffness, damping, mass; interruption keeps velocity) live only in the optional `motion()` renderer; the **Lit adapter exposes only the default SVG surface**, which has `svgAnimation` (tween, 240 ms ease-out default, respects Reduce Motion as a snap) ([motion boundary](https://unpkg.com/@tanstack/charts@1.5.0/docs/examples/themes-and-motion.md)). Whether a Lit host can take `motion()` is unproven. Same raw spring form as Q11 | SVG, per-mark style incl. corner radius, grid, axes, focus guide. Medium-close, we style it | Paint uses `currentColor` (light/dark follows CSS `color`); palette `--ts-chart-1..n` and tooltip, focus, crosshair vars; the rest comes from options ([styling](https://unpkg.com/@tanstack/charts@1.5.0/docs/guides/themes-and-styling.md)) | `role=img`, label, `<desc>`; keyboard focus over points; linked data table example; live-region tooltip; no sonification | **Lit adapter, light DOM (not shadow)**, one `defineChartElement()`; Lit SSR not yet a tested contract; subpath imports keep it tree-shakeable | ok |

Criterion 6 (size) is in section 2. Browser floor: all ten are plain DOM, SVG or canvas libraries and none documents a need beyond current evergreen browsers, but **none was run in Safari 26.2, Chrome 135 or Firefox 147 for this doc** (unverified).

## 4. Notes

### Motion (criterion 1)
- No classic library takes a spring. Their easings are named curves.
- Our rule (doc 02): interruptible means JS spring, the rest means CSS `linear()`. A chart that redraws on data change is a `state` animation, entry is `enter`.
- With canvas libraries (ECharts, Chart.js, uPlot) our tokens cannot reach the tween at all. With SVG ones (Highcharts, Apex, Unovis, Plot) we could animate attributes ourselves, but then we are rebuilding the animation layer.
- Reduce Motion switches exist in ApexCharts (`respectReducedMotion`) and TanStack Charts; both snap, Q12 wants a fade for movement.
- TanStack Charts is the only one found with a spring, in its optional `motion()` renderer. The Lit adapter documents only `svgAnimation` (a tween). A spring through Lit needs a spike.
- A hybrid (D3 maths plus our own SVG) uses our solver and the motion controller directly.

### Apple look (criterion 2)
- Nothing ships the Swift Charts look. Every option needs our styling: rounded bar ends, soft grid, no axis lines, a vertical rule mark with a point on hover.
- SVG libraries style through CSS. Canvas libraries style through JS options.

### Tokens (criterion 3)
- Canvas needs a re-render on a theme or accent change and resolves CSS vars in JS (`getComputedStyle`). SVG reads `var(--glass-...)` live. P13 (three accent levels) is much easier with SVG.

### A11y (criterion 4)
- Only Highcharts has sonification, and it is commercial. Nothing else we found does audio graphs.
- Our `a11y` helpers (`announce`, `aria`, `label`, `preferences` in `packages/core/src/a11y`) can host a data table fallback and a keyboard model for any SVG option. Audio graph via Web Audio would be our own work in every case.

### Custom elements (criterion 5)
- Canvas charts work in shadow DOM; CSS-file ones (uPlot, Apex) need the stylesheet adopted into the shadow root.
- TanStack's adapter uses light DOM on purpose (to inherit fonts and variables). Inside our own shadow root it may still work, since our custom property tokens inherit through shadow boundaries; unverified.

### Maintenance
- Active (release in the last two months): Chart.js, Apex, Highcharts (3 months), Plot, D3, Unovis, TanStack.
- Slower: ECharts (7 months), uPlot (about 21 months, last release 2025-03-14).
- TanStack Charts is young: package created 2026-07-29, 1.0 declared stable, five months old. This is its main risk.

### Out of scope, one line each
- Recharts, visx, Victory, Nivo: React only ([visx](https://airbnb.io/visx/)).
- Swift Charts: native Apple framework, no web.
- Lightweight Charts (Apache-2.0, 5.4.0): finance charts only, canvas.
- Chartist 2.4.0 (MIT or WTFPL): small SVG charts; not examined in depth.
- Ignite UI web components: commercial suite.
- Carbon Charts: no web component package found on npm (`@carbon/charts-web-components` returns nothing).
- No other web-component-native chart library found that is maintained and not commercial.

## 5. Build our own

| Criterion | Own build |
|---|---|
| Motion | Full: our solver (`motion/spring.ts`), motion controller, motion map; fade under Reduce Motion |
| Apple look | Full control |
| Tokens | SVG with CSS vars: live, no re-render |
| A11y | Our helpers; audio graph and keyboard per mark are our work |
| Custom element | Lit, shadow DOM, side-effect-free |
| Size | Small: only the marks we ship |
| Licence | Ours |
| Effort | Large. Axes, scales, ticks, legend, tooltip and focus, bar, line, area, pie at least. Rough guess: 3 to 5 weeks, not measured |

**Hybrid:** use D3 modules for the maths (`d3-scale`, `d3-shape`, `d3-array`, ISC) and render SVG in Lit ourselves. This takes the hardest maths (ticks, nice domains, curves, arcs) off us and keeps every other row of the table above. Effort is smaller than a full own build, still L. TanStack itself depends on the same D3 modules.

## 6. Verdict (confirmed by the owner, D: G29, 2026-12-14)

| | Pick |
|---|---|
| **Chosen** | **Hybrid: D3 modules for maths (ISC), our own Lit and SVG rendering, our own motion tokens** |
| **Runner-up (not chosen)** | **TanStack Charts** (MIT) behind our own `glass-chart` wrapper |

Reasons for the pick:
- Motion is the hard rule (Q10, Q11, Q12): only our own rendering drives `enter/exit` and `state` with our solver and a fade under Reduce Motion. No library does.
- TanStack's spring is only in its optional `motion()` renderer; the documented Lit adapter has a tween (`svgAnimation`) and snaps under Reduce Motion. That is not our tokens.
- SVG with our CSS vars gives accent (P13) and light/dark live, and full Apple styling.
- D3 modules are mature, ISC, tree-shakeable and import-safe (Q24); a few kB per module.
- Cost: large effort (axes, focus, tooltip, table fallback, keyboard); audio graph is our work in every option.

What a spike must show to flip to TanStack Charts:
- Its `motion()` renderer works in a Lit host inside our shadow root, fed our stiffness, damping, mass.
- Reduce Motion can become a fade, not a snap.
- Apple look reachable with options and CSS alone; Lit SSR or import safety acceptable.
- Its API holds still: the package is five months old.

Why not the others: classic libraries cannot take our motion tokens (canvas or named easings only); Highcharts and ApexCharts have commercial terms that clash with shipping a library; uPlot has no animation and no a11y.

Q28 (own library, no adopted UI kits) was about UI kits; the hybrid is closest to its spirit.

**Confirmed:** the owner picked the hybrid on 2026-12-14. It is recorded as G29 in [../decisions.md](../decisions.md); C3-17 is unblocked (tag names per chart type are still to be chosen there).

## 7. Spike results

Spike in [`prototypes/chart-spike/`](../../prototypes/chart-spike/) (run: `npm install && npm run dev`, port 5190). The same 7 bars and 30 points in four Lit elements with a shadow root; our spring solver and motion tokens are imported from `packages/core/src`. Evidence in `prototypes/chart-spike/evidence/`: `light-dark.png`, `enter-frames.png` (frames at 40, 120, 220, 350, 550 ms, fake clock), `motion.webm`. Measured 2026-12-14, Chromium only. Section 6 is unchanged; this section is facts, not a decision.

| | D3 hybrid | TanStack Charts | Chart.js | ECharts (tree-shaken) |
|---|---|---|---|---|
| Works in shadow DOM | yes | yes, through its own host (`mountChartRenderer`) into our container. The `<tanstack-chart>` element itself (light DOM) was not tried inside a shadow root | yes | yes (SVG renderer) |
| Uses our spring tokens | yes (`Spring` class + `spring.snappy`/`smooth`/`fade`) | yes: `motion()` takes our stiffness, damping, mass (from `toPhysical`). Not possible through the `@tanstack/lit-charts` element, see below | partly: our curve sampled as a named easing, duration = settle time, no velocity carry-over | partly: our curve passed as an easing function (zrender accepts it, the option types do not list it), same limits |
| Reduce Motion | fade (our `fade` token drives opacity, values snap) | fade: `motionLite` with the `fade` settle time and `ease-out` (not our spring); we remount on data change, else it would tween positions. `motion()` alone snaps | snap, then a fade of the canvas element by our code | snap, then a fade of the container by our code |
| Accent + dark live via CSS vars | yes | yes (`var()` accepted in fill, stroke, theme, gradient stops) | re-render needed (canvas; `update()` after reading the variables again) | yes for solid colours (`var()` survives in the SVG renderer); gradient stops cannot use `var()` |
| Built size, min / min+gzip, Lit excluded | 69.4 kB / 19.4 kB | 244.6 kB / 67.4 kB (with `motion()`); 149.5 kB / 43.7 kB with the Lit element and no `motion()` | 227.7 kB / 67.9 kB | 698.9 kB / 200.6 kB |
| Our own code (lines, panel file) | 173 | 143 | 149 | 120 |

Size notes: each approach built as its own entry with Vite (minified), `lit` excluded. Every entry includes our shared shell (base class, store, spring, tokens, colour tokens): 11.1 kB / 3.5 kB. Shared shell code is 145 lines (`base.ts`) and 97 lines (`store.ts`). With Lit bundled in, add about 19 kB / 6.1 kB. Method: `npm run sizes`.

**TanStack and the Lit adapter.** `@tanstack/lit-charts` 1.5.0 is marked as a compatibility package; the newer adapter is `@tanstack/charts/lit`. Its `Chart` element renders in light DOM and builds its options in `toHostOptions()`, which sets `renderer` to the plain SVG renderer after spreading the caller's options. There is no way to pass `motion()`. What it offers: `renderSvg` and the definition's `svgAnimation` (duration plus a named easing or an easing function of progress; I did not try feeding it our spring). So `motion()` works in a Lit host only by mounting the framework-neutral host ourselves.

What could not be made Apple-like:
- D3 hybrid: nothing blocked; there is no selection rule mark or focus ring yet (not built in the spike).
- TanStack: grid and tick labels came out too faint until `strokeOpacity: 1` and tick label `opacity: 1` were set (defaults multiply the colour's own alpha); axis margins are automatic, so the plot area differs by a few pixels from the others.
- Chart.js: canvas text and 1 px lines are fine, but the accent and theme are JS values, so no live CSS variables; the bar update with `update('none')` kept old colours, so a normal update is used.
- ECharts: the area under the line is a flat fill at 16% opacity, not the fading gradient, because gradient stops need colours zrender can parse; its `smooth` curve is its own bezier, not monotone; labels need `fontSize` set on every axis.
