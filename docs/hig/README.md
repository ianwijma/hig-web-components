# HIG research: index and consolidation

Project: Web Components that look, feel and animate like Apple's native UI (Liquid Glass), for web and Electron/Tauri.
**Target: iOS 27 / macOS 27** (decision Q3 in [../decisions.md](../decisions.md)). Docs 01 to 08 were written against "iOS 26 / macOS 26" and still say so in places; Apple's current design kits (doc 10) are 27 only.
Consolidated 2026-12-13 from docs 01 to 12. Contradictions between docs 01 to 08 were re-checked against primary sources the same day (section 4). Only decisions in [../decisions.md](../decisions.md) are decided; everything else here is research. Line refs are `file:line` in this folder.

## 1. Index

| File | Covers | Confirmed / corrected / unverified |
|---|---|---|
| [01-foundations.md](01-foundations.md) | Color, dark mode, layout, materials, a11y, RTL, branding | 21 / 4 / 11 (36 rows, my count) |
| [02-motion.md](02-motion.md) | Apple motion, spring math, timings, web motion techniques, tokens | 29 / 16 / 19 (64 rows, doc's tally) |
| [03-materials-liquid-glass-web.md](03-materials-liquid-glass-web.md) | Glass anatomy, CSS/SVG/WebGL techniques, tiers T0-T3, prototypes P1-P6 | 19 / 18 / 7 (52 rows, doc's tally, row 31 moved to confirmed on 2026-12-13; +6 new facts, 2 partial) |
| [04-typography-icons-licensing.md](04-typography-icons-licensing.md) | SF fonts, type tables, font and SF Symbols licences, icon sets, icon animation | 44 / 22 / 15 (81 rows, my count) |
| [05-components-controls.md](05-components-controls.md) | Buttons, menus, inputs, status, content controls; metrics sources | about 30 / about 15 / 10 open (no tally in doc; my count of log rows) |
| [06-components-navigation-patterns.md](06-components-navigation-patterns.md) | Bars, sidebars, sheets, alerts, lists, macOS chrome, app-shell recipes | about 170 / 20 / 13 metric groups open (doc's tally) |
| [07-webgl-effects.md](07-webgl-effects.md) | WebGL/WebGPU glass, html-in-canvas, capture paths, native materials, W1-W6 | 8 / 7 / 10 open (21 rows, my count; +6 resolved-new) |
| [08-existing-libraries.md](08-existing-libraries.md) | Ionic, Framework7, Glisse, Glass-HQ, glassy-liquid etc.; adopt vs build | Fact-checked 2026-12-13 (s7): 10 confirmed / 6 corrected of 16 rows; 10 candidates added; verdict "build new, borrow pieces" held (now decided, Q28) |
| [09-glass-renderer-architecture.md](09-glass-renderer-architecture.md) | One component, three swappable glass renderers (CSS / SVG lens / WebGL); selection ladder; measured file sizes | Design verdict "holds"; checked by running the prototype in 3 browser variants; its fps came from software rendering (superseded by 12) |
| [10-figma-metrics.md](10-figma-metrics.md) | About 500 measured values from Apple's iOS 27 / macOS 27 Figma kits (sizes, radii, colours, glass layer stacks, type) | Read from the Figma API JSON; second pass re-checked about 330 node ids, 5 mismatches fixed (s10); measurements only, no assets copied |
| [11-glass-method-compatibility.md](11-glass-method-compatibility.md) | Which engines support CSS, SVG lens and WebGL glass; cost model; where "always WebGL" fails | 3 owner claims tested: partly true / partly true, unproven / false; sources S1-S29 opened 2026-12-13 |
| [12-benchmark-results.md](12-benchmark-results.md) | Real-device glass benchmark: desktop, Android, iPhone; charts in [img/](img/) | 4 runs, 3 devices, 2 repetitions per ramp (iPhone WebGL 1); 9 benchmark bugs listed; 60 Hz cap on all runs |
| [13-icon-sets.md](13-icon-sets.md) | Open icon sets compared (Tabler, Ionicons, Lucide, Phosphor, Material Symbols); excluded sets; 12 test concepts; picture in [img/](img/) | Owner chose Tabler (2026-12-13); closeness to SF Symbols judged from SVGs only, not verified side by side |
| [14-chart-libraries.md](14-chart-libraries.md) | Ten chart libraries compared on motion, Apple look, tokens, a11y, custom elements, size, licence; build-own and hybrid options | Confirmed by the owner (D: G29, 2026-12-14): D3 hybrid (d3-scale, d3-shape maths, own Lit + SVG rendering); TanStack Charts was the runner-up, not chosen; no browser-floor test run |

Doc 08 status: fact-checked on 2026-12-13 (verification log s7). Its verdict (build new, borrow pieces) held and the owner then decided it (Q28). The first draft's claim that every glass kit with refraction is React-only was removed: glassy-liquid, amazing-glass, gentpan/liquidglass and hwyuanzi/LiquidGlass-UI are custom-element kits. Still unverified in 08: all visual quality and fps of the third-party demos, Ionic Shadow DOM per component, Tauri/Electron behaviour of Ionic, Framework7 and Konsta.

## 2. Key findings (14)

1. **Metrics are now measured.** Apple prints almost no metrics, but doc 10 holds about 500 values read from the iOS 27 / macOS 27 Figma kits (control heights, radii, bar and sheet sizes, sidebar and window chrome, colours, type, glass layer stacks), double-checked. (10, 01 s3b, 05 s0, 06 s7)
2. **Figma gap.** The kit's `GLASS` effect carries no parameters (no refraction, dispersion, frost values); only the surrounding fills, shadows and blend modes are known. No increased-contrast colours, no variable names. Apple's kits are 27 only; there is no 26 kit. (10 s4.1, s7)
3. **Spring math is verified** against Apple's own examples: stiffness = (2pi/duration)^2. Settle times are 0.735 / 0.697 / 0.819 s for smooth / snappy / bouncy, not 1.0-1.2 s. (02 s2.1-2.2)
4. **Apple publishes no Liquid Glass timings.** Push, sheet, menu, switch timings need device measurement. Scroll constants 0.998 / 0.99 / 0.55 are community numbers. Not in Figma by design. (02 s2.3-2.5, 10 s7)
5. **Motion rule:** gesture-driven or interruptible = JS spring; everything else = CSS `linear()`. View Transitions are not gesture-interruptible. (02 s3.3-3.4)
6. **Glass in plain CSS has no refraction.** `backdrop-filter: url()` SVG displacement works in Chromium only (Safari bug 245510, Firefox bug 1961378 open). CSS blur is the only method in every engine. Tiers T0 opaque, T1 blur, T2 SVG lens, T3 shader. (03 s1, s2.2, s4, 11 s2)
7. **WebGL can do:** refraction, dispersion and shape morph over a backdrop the app declares (image, video, gradient), in every engine with WebGL (API 97.5% global). Live page content only via html-in-canvas: Chrome/Edge/WebView2 157+, app root moved into the canvas. **Cannot:** read the page behind it in Safari, Firefox, WebKitGTK or Electron stable (Chromium 156); glass over glass (falls back); no-GPU setups (Chrome deprecates the SwiftShader fallback). Linux WebGL is about 87%. Context cap 16. (07 s0-s2, 11 s1-s4)
8. **The swap design holds.** One component, one `<glass-surface>`, three renderers swapped live with all state kept (sheet, tab, toggle, menu). Sizes (bytes / gzip): spring 2,000 / 856; core 15,329 / 5,926; CSS renderer 3,325 / 1,400; SVG 6,022 / 2,614; WebGL 26,533 / 9,206; 6 components 16,537 / 4,889. WebGL costs about 3-5 weeks for the real library. (09)
9. **Text can be glass in all three methods** (`prototypes/glass-text`: clock and text in CSS, SVG lens and WebGL). Text contrast over refracted content has no tested method yet. (11 s4, prototypes README)
10. **Benchmark verdict.** "WebGL is fastest": tie with CSS on desktop (both 64+), yes on Android (3x CSS), yes on iPhone (1 repetition). "WebGL is best supported": no, on all devices. WebGL wins only over a declared backdrop. (12 Verdict)
11. **Surfaces sustained at 60 fps** (60 Hz cap; "64+" = never broke at the top level): see table below. (12 "Surface ramp")
12. **WebGL costs main-thread time:** desktop 13.4-13.8 ms per frame at 64 surfaces (CSS 2.0-2.9), Android 12.8 ms at 48, iPhone 0.7 ms at 1 surface rising to 4-6 ms at 32-64 (CSS 0.0-0.6 on phones). GPU cost is tiny (0.11-0.18 ms). WebGL blur is clamped at 28 px and its blur ramp never ran. On iPhone SVG equals plain blur: WebKit does not render SVG filters in `backdrop-filter`. (12)
13. **Licences and icons.** SF Pro and SF Symbols licences bar embedding, web serving and non-Apple use: reference fonts by keyword, never ship SF Symbols or traces. `ui-*` keywords are Safari-only. No free icon set equals SF Symbols; the owner chose Tabler Icons as the supported set (2026-12-13, doc 13). Browser floor moved: scroll-driven animations Firefox 159, cross-document View Transitions Firefox 162; no `prefers-reduced-transparency` in Safari; `corner-shape` only in Safari 27.3 beta. (04 s2.1-s4, 02 s3.1, 01 s3c)
14. **Build new (decided, Q28).** No existing library combines custom elements, refraction, springs and desktop controls with broad HIG coverage; glassy-liquid is the strongest candidate but lacks about 40 of roughly 60 HIG components. Reuse cores: popover + anchor wrapper, roving-focus engine, form-associated base, spring mixin. (08 s0, s7.4, 05 s7, 06 s8)

Most surfaces held at 60 fps (doc 12, "Surface ramp"):

| Device | CSS | SVG | WebGL declared | WebGL live |
|---|---|---|---|---|
| Desktop (60 Hz) | 64+ | 16 | 64+ | 48 |
| Android 10 (60 Hz) | 16 | 4 | 48 | 48 |
| iPhone (60 Hz cap) | 12 | 12 (plain blur) | 64+ (rep 1 only) | not supported |

## 3. What cannot be settled yet

Doc 10 and the benchmarks settled these items, so they are no longer open: control heights and radii per size (iOS and macOS), nav/tab/toolbar heights, sheet/alert/menu/popover/window radii, grabber, medium-detent ratio, sidebar widths and row heights, traffic lights, table rows, macOS focus ring (spread 3.5 plus 1, 50% opacity), colour values for labels, fills, backgrounds, how many glass surfaces each method holds at 60 fps on desktop, Android and iPhone, whether WebKit renders SVG lens (it does not), switch-design viability. Ionic/Framework7 numbers in docs 05 and 06 are superseded where doc 10 s8 lists both values.

### Still needs a real device (240 fps recordings or a probe app)
- Every Apple UI timing: push/pop, sheet spring, dismiss threshold, context menu, alert, switch, press, row highlight (02 s2.3, s6)
- Keyboard curve 7 and duration (02 s2.3)
- Scroll: deceleration rates, rubber-band constant, spring-back, pan threshold, 150 ms touch delay (02 s2.4)
- Liquid Glass motion: interactive scale/bounce, morph spring, tab-bar minimise (02 s2.5)
- Overscroll behaviour of Firefox and Chrome on macOS (02 s3.4)
- Whether `corner-shape: squircle` matches Apple's curve (01 s3c, 07 s8)

### Not in Apple's Figma kit (doc 10 s7)
- Glass recipe numbers: the `GLASS` effect has no refraction, depth, dispersion or frost values; only the layer stack around it is known
- Increased-contrast and Reduce-Transparency colour values; Figma variable names (token lacks scope); dark fills for some swatches (placeholders)
- iOS picker wheel, colour wells, inset grouped list radius, iPad sheet detents, macOS control size sets (mini to extra large), Dynamic Type category mapping
- Per-device spec page not yet read (01 Q15); SwiftUI versus UIKit gray values (01 Q16)

### Benchmark gaps (doc 12 "What the data cannot say yet")
- **Full app benchmark results pending** (scripted app scene; did not run on any device). Live page content (text, video, scrolling) is untested
- **Older iPhone not yet run**; 120 Hz untested (every run capped at 60 Hz); other Android and desktop GPUs
- Limits above 64 surfaces (CSS and WebGL declared on desktop, WebGL declared on iPhone); WebGL blur above 28 px
- CSS and SVG drawing correctness was never confirmed by a human; surfaces drawn vs fallback is not recorded per step
- Method order not interleaved; 9 benchmark bugs open (doc 12), fixes pending

### Needs a prototype or test page per engine
- Shadow-root `url(#id)` resolution; overscan need; nested-glass behaviour (03 s2.4, P2, P3)
- Firefox 162 and desktop Safari 27.2 behaviour for `backdrop-filter: url()` (03 s2.2); iPhone WebKit is settled
- html-in-canvas on Chrome 159: scroll lag, same-origin iframes, Electron switch (07 s1.1, s8); per-frame cost on Android and desktop is measured (doc 12)
- Electron: `restrictTo()` on a granted frame stream; `--max-active-webgl-contexts` (07 s1.3, s1.8)
- WebGPU in WKWebView; WebGL2 on WebKitGTK GPU setups; **WebKitGTK test of the prototypes** (owner wants it first, Q22) (07 s8)
- `CSS.supports` in WebKitGTK 2.54 (scroll-driven, anchor, popover); WKWebView version on macOS 26.x (02 s6, 06 s11)
- Which properties run on the compositor, per engine (02 s3.2)
- `reduced-transparency` resolution in Electron/WebView2; Playwright emulation (03 s2.3, 01 s5)
- `system-ui` per OS, optical sizing and tracking in Chromium; `env()` and autofill in shadow DOM (04 Q16, 01 s3)
- Visual quality and fps of the third-party OSS demos (07 s5, 08 s2)
- `macOSPrivateApi` acceptability; transparent-WKWebView backdrop-filter (07 s8)

### Needs neither (legal counsel or maintainer reply)
- SF Pro / SF Symbols reading for Electron on macOS, visionOS gap, "System-Provided Images" (04 Q8, Q11-13)
- Framework7 Icons derivation (04 Q15); Remix licence (04 Q14); kube.io and ybouane licences (03 Q19, 07 Q17)

## 4. Contradictions between docs (all 13 checked 2026-12-13 against primary sources)

Line numbers in the "Docs" column are the pre-fix lines. All wrong statements were corrected in place and each fix has its source URL next to the claim and a row in that doc's verification log. Status: resolved = the primary source settles it; unresolved = needs a prototype, device or Figma kit. Rows 8 and 9 (bar heights, switch size) are now also answered by doc 10 (bar frame 95, capsule 62; switch 64x28).

| # | Topic | Resolution | Source URL | Status |
|---|---|---|---|---|
| 1 | html-in-canvas shipped? (03:92, 03:289, 03:314 vs 07:17, 07:28, 07:252) | **Doc 07 right.** Stable in Chrome 157 (2026-11-03) and Edge 157 (2026-11-05); BCD `drawElementImage` Chrome/Edge/WebView 157, flagged experimental and non-standard-track; not in Firefox or Safari. The chromestatus status text "In development" is stale (the same record lists desktop/Android/WebView 157). Doc 03 fixed | https://developer.chrome.com/blog/html-in-canvas ; https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/157 ; https://chromestatus.com/api/v0/features/5172548013916160 ; https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/platform/runtime_enabled_features.json5 (`CanvasDrawElement` stable) | resolved (behaviour in Chrome 159 still needs prototype 7) |
| 2 | html-in-canvas origin trial end (03:92, 03:355 vs 07:28, 07:315) | **Doc 07 right.** Trial stage 148 to 150, extended to 154 (June 2026), then to 160 (Sept 2026). Doc 03's "correction" to 150 read only the base stage. Doc 03 log row 31 moved from corrected to confirmed | https://developer.chrome.com/blog/html-in-canvas-ot-changes ("extended through Chrome 160") ; https://chromestatus.com/api/v0/features/5172548013916160 (extension stages) | resolved |
| 3 | WebKitGTK stable (03:121 vs 02:148, 07:36, 06:453) | **2.54.4 (2026-12-02) is right.** 2.52 was the stable series 2026-03-18 to 2026-09-16; 2.55.1 (2026-12-02) is a development release. Doc 03 fixed | https://webkitgtk.org/news.html | resolved |
| 4 | View Transitions in WebKitGTK (02:177 vs 06:493, 06:513) | **Doc 02 right.** Same-document since 2.46 (listed in the 2.46 highlights), cross-document since 2.48. Doc 06 table filled in | https://webkitgtk.org/2024/10/04/webkitgtk-2.46.html ; https://webkitgtk.org/2025/04/08/webkitgtk-2.48.html | resolved |
| 5 | Edge stable (02:175, 05:510 vs 07:35) | **Doc 07 right.** Edge stable is 159.0.4402.55 (2026-12-10). The "158" came from MDN BCD 8.1.13, stamped 2026-12-10 14:22, which still lists 159 as beta. Edge numbers match Chrome's but ship about 2 days later. Docs 02 and 05 fixed | https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel | resolved |
| 6 | electron-liquid-glass activity (07:142 vs 08:36) | **Both true.** Last commit on `main` 2025-09-30 (a50d96f), release v1.1.1 2025-09-17; `pushed_at` 2025-12-08 is a Dependabot branch push. 595 stars. Docs 07 and 08 now state both | `gh api repos/Meridius-Labs/electron-liquid-glass` (commits, branches, releases); https://github.com/Meridius-Labs/electron-liquid-glass | resolved |
| 7 | iOS minimum touch target (01:186 vs 05:18, 05:49) | **No conflict.** Accessibility page table: iOS/iPadOS default 44x44 pt, minimum 28x28 pt (macOS 28 / 20). Buttons page: a button "needs a hit region of at least 44x44 pt" as a general rule. 44 = default, 28 = floor. Doc 05 wording aligned | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json ; https://developer.apple.com/tutorials/data/design/human-interface-guidelines/buttons.json | resolved |
| 8 | Nav bar / tab bar heights (01:203 vs 06:476, 06:477, 06:479) | **No conflict, different generations.** Ionic `toolbar.ios.vars.scss` min-height 44, `tab-bar.ios.scss` 50 (pre-26 look); Framework7 `navbar-vars.less` iOS 76, `toolbar-vars.less` iOS 64 (its iOS 26 styles). Apple's HIG JSON (tab-bars, toolbars, layout) prints none of 44/49/50/62/83. The forum "62 px / 83 px" has no device attribution (iPhone SE 2nd gen vs iPhone 16 Pro screenshot). Docs 01 and 06 annotated | https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/toolbar/toolbar.ios.vars.scss ; https://github.com/framework7io/framework7/blob/master/src/core/components/navbar/navbar-vars.less ; https://developer.apple.com/forums/thread/796986 | resolved (no conflict); real iOS bar heights now in doc 10 (tab bar frame 95, capsule 62, nav bar compact 54) |
| 9 | iOS switch size (05:498, 05:499, 05:501) | **No conflict, different generations.** Ionic `toggle.ios.vars.scss` 51x31 (classic); Framework7 `toggle-vars.less` iOS 64x28 (iOS 26 styles; Material 52x32); third-party measurement of iOS 26 63x28. Doc 05 log row added | https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/toggle/toggle.ios.vars.scss ; https://github.com/framework7io/framework7/blob/master/src/core/components/toggle/toggle-vars.less | resolved (no conflict); kit value 64x28 (doc 10) |
| 10 | Anchor positioning "full" floor (02:166 vs 05:62, 05:450) | **Doc 05 right, doc 02 over-generalised.** BCD 8.1.13: `anchor-name`, `anchor()`, `position-area`, `position-try-fallbacks` have no partial flag (Chrome 125 / 129 / 128, Firefox 147, Safari 26). Only `position-anchor` is partial (initial value) until Chrome 151, Firefox 151, Safari 27. Doc 02 fixed | https://github.com/mdn/browser-compat-data/blob/main/css/properties/position-anchor.json ; https://github.com/mdn/browser-compat-data/blob/main/css/properties/anchor-name.json | resolved |
| 11 | Safari 27.3 `corner-shape` (01:216 vs 02:171, 06:446, 06:507) | **Docs 02 and 06 right.** Safari 27.3 beta (2026-12-07) notes: "Added support for the `corner-shape` property"; the same notes add `popover=hint` and `closedby`. Latest stable Safari is 27.2, so no stable Safari has it. Doc 01 fixed | https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes | resolved |
| 12 | How to pick the platform skin (04:184 vs 05:56, 01:221) | **No factual conflict.** Two axes: skin (iOS vs macOS metric set; doc 04 says theme or attribute) and density (touch vs pointer; docs 01 and 05 use `pointer`/`hover` media features, supported Chrome 41, Firefox 64, Safari 9). Cross-notes added in docs 04 and 05. Mechanism is Q1 (decided: platform attribute) | https://developer.mozilla.org/en-US/docs/Web/CSS/@media/pointer | resolved (not a fact question) |
| 13 | Electron / WebView2 Chromium mapping (02:174 vs 03:118, 07:34-35) | **Docs 03 and 07 right, doc 02 stale.** Electron 45.7.0 (2026-12-09) = Chromium 156.0.8078.129; 44.12.2 = 152; 43.9.2 = 150; 46.0.0-beta.3 = 160. WebView2 Evergreen follows Edge (Runtime 157.0.4341.42 on 2026-11-06). Doc 02 fixed | https://electronjs.org/headers/index.json ; https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution ; https://learn.microsoft.com/en-us/microsoft-edge/webview2/release-notes/runtime/157 | resolved |

Count: 13 of 13 resolved from sources. Facts that changed a conclusion: rows 1 and 2 (html-in-canvas is shipped), 3 (stable is 2.54), 5 (Edge 159), 10 (anchor positioning usable from Safari 26 / Firefox 147 with `position-anchor` set), 11 (`corner-shape` in no stable Safari).

## 5. Prototypes (all in [../../prototypes/](../../prototypes/README.md), throwaway research code)

Open: [prototypes/README.md](../../prototypes/README.md). None of this is library code.

| Path | What it shows | What it proved |
|---|---|---|
| `springs/` | Spring playground: JS spring vs CSS `linear()`, sheet, push/pop, liquid dots | JS spring keeps velocity on retarget, `linear()` loses it (02 s3.3); solver is small (doc 09: 2,000 B) |
| `glass-css/` | CSS glass lab, T0/T1 baseline | CSS blur is the one method that works in every engine (03, 11) |
| `glass-svg-lens/` | SVG displacement lens over the live page | Refraction over live content in Chromium only; WebKit does not render it (11, 12) |
| `glass-webgl/` | WebGL glass: refraction, liquid merge, morph | Full refraction and morph over a declared backdrop; cannot see the page behind (07, 11) |
| `glass-switch/` | One set of components, three swappable renderers, auto-detect, watchdog, live toggle | Swap design holds, state survives a switch; measured file sizes (09) |
| `glass-text/` | Glass clock and text in CSS, SVG lens and WebGL | Text can be glass in all three methods |
| `glass-bench/` | Benchmark (surface, area and blur ramps, headroom, full app) plus `analyze.py` | Real-device numbers for desktop, Android, iPhone (12); 9 bugs found in the benchmark itself |
| `candidates/` | Screenshots and links of 9 existing libraries (393x852) | Comparison only for decision Q28 (build new); shots are third-party demos |

Still unbuilt (from the 14 planned items, docs 02, 03, 07):

| Item | Doc | Note |
|---|---|---|
| materials ladder vs native screenshots, contrast measured | 03 P1 | needs native reference shots |
| shadow-DOM filter scope (nested roots, slotted content) | 03 P3 | |
| a11y fallbacks (reduced transparency, contrast, forced-colors, manual override) | 03 P6 | only a ladder step in 09, not tested |
| hybrid overlay specular (WebGL light layer on CSS blur) | 07 W2 | |
| Electron backdrop capture (`getDisplayMedia` + `restrictTo()`) | 07 s1.3 | needs an Electron shell |
| motion technique matrix per engine (`linear()` vs WAAPI vs JS) | 02 s3.3 | only the `springs/` page exists |
| engine feature probe (WebKitGTK 2.54, WKWebView, compositor, overscroll) | 02 s6 | WebKitGTK run wanted first (Q22) |
| Full app benchmark run on devices | 12 | page exists, no results |
| blur bench for WebGL (Kawase vs mips) | 07 W6 | ramp never ran for WebGL |
| `glass-text`, merge/morph and html-in-canvas live on real devices | 07 W3, W4 | built, run only headless in Chromium 160 |

## 6. Consolidated open questions

"Research suggests" is a pointer to what the docs favour, not a decision. **Decided questions are marked and listed in [../decisions.md](../decisions.md).** Question numbers are not renumbered. Still open or under discussion: [../open-questions.md](../open-questions.md), which also holds **Q30 (glass method policy)**, added after docs 11 and 12 and not in this table. Dropped as implementation detail: settle-window timing, `corner-shape` use, engine detection method, View Transitions use, shader-math copying (folded into Q29), Safari-27.3-only features (folded into Q21), tooltip home, alert focus default.

| Q | Question | Options | Research suggests (not a decision) | Docs |
|---|---|---|---|---|
| **Scope and platforms** | | | | |
| Q1 **DECIDED** | Which platforms to mimic, how is the skin picked, and what has priority? | (a) iOS and macOS in one codebase, density by tokens and an explicit `platform` attribute; (b) iOS first, macOS later; (c) macOS/desktop shells first | **Decided 2026-12-13: (a) both platforms, one codebase, platform attribute switches the size set; prototypes start with iOS.** Original note: docs 04 and 05 cover different axes (section 4, row 12) | 01 Q2; 04 Q2; 05 Q6; 06 Q2, Q10 |
| Q2 | What is out of scope? | (a) skip tvOS/watchOS/visionOS, lockups, activity rings, digit entry, rich text, system experiences, fake OS chrome; (b) also skip charts and macOS-only controls; (c) include some later | (a): no web analogue; HIG advises against custom window UI; leave menu bar to Electron/Tauri | 05 Q11, Q12, Q15, Q16; 06 Q5, Q6, Q12 |
| **OS version target** | | | | |
| Q3 **DECIDED** | Which OS generation do visuals and metrics target? | (a) 26 only; (b) 27 only; (c) both, with tokens per generation | **Decided 2026-12-13: (b) iOS 27 / macOS 27 only.** The briefs said 26, but Apple's current kits are 27 only; research docs 01 to 08 still say 26 in places | 01 Q14; 05 Q5, Q18; 06 Q16; 08 Q2 |
| **Glass fidelity and WebGL** | | | | |
| Q4 | What is the v1 glass ceiling? | (a) T0 + T1 only; (b) plus T2 SVG lensing (Chromium); (c) plus WebGL light layer or inverted-scene refraction | Lead's proposal (a) core with (b) opt-in is **replaced by Q30**: see open-questions.md. Facts: lensing is Chromium-only; WebGL cannot see the backdrop; benchmarks (12) show WebGL holds more surfaces on phones | 01 Q4; 02 Q5; 03 Q1, Q2; 05 Q4; 06 Q4; 07 Q2; 08 Q1 |
| Q5 | Where does WebGL live and how is the canvas placed? | (a) separate optional package; (b) in core; (c) none. Canvas: library-injected singleton vs app-placed `glass-root` wrapper | (a): the canvas is decorative and removable (07 s6); singleton needs host consent. Doc 09 prototype keeps WebGL as one swappable renderer (26.5 kB) | 07 Q1, Q3; 03 Q6; 09 |
| Q6 | What supplies the backdrop for full refraction? | (a) app-supplied texture (image/video/gradient); (b) html-in-canvas live DOM (Chromium 157+); (c) neither | (a) for opt-in hero surfaces; (b) experimental only. (b) shipped in Chrome/Edge 157 but BCD flags it experimental and non-standard-track; Safari and Firefox have no support (section 4, row 1) | 07 Q4, Q5; 03 Q15, Q17 |
| Q7 | Policy for Reduce Transparency and Increase Contrast? | (a) opaque floor; (b) Apple-like "frostier" and black/white plus border; (c) media query plus manual attribute plus host bridge | (c) for the trigger, because Safari lacks the media query; Apple itself does (b) (WWDC 219); opaque is simpler | 01 Q5; 03 Q7, Q13, Q20; 06 Q4 |
| Q8 | GPU budget and what happens without a GPU? | (a) hard cap on glass surfaces, silent CSS fallback; (b) no cap; (c) fallback plus visible notice | (a): fallback ladder ends in T1/T0; design for the 16-context cap. Measured limits per device: doc 12 | 03 Q3, Q4; 07 Q8, Q9, Q16; 12 |
| Q9 | Expose native window materials (Tauri `windowEffects`, Electron vibrancy, `electron-liquid-glass`)? | (a) no; (b) opt-in host-bridge adapter; (c) first-class | (b): window-level only, macOS-only, private-API risk | 07 Q13, Q14; 08 Q4; 03 Q11 |
| **Motion engine** | | | | |
| Q10 | Build the spring solver or depend on a library? | (a) own small closed-form solver; (b) Motion (MIT); (c) port Glisse/glassy-liquid/Ionic pieces | (a): formulas verified, requirements small (02 s3.5); prototype solver is 2 kB (09); (b) as fallback | 02 Q1; 08 s4 |
| Q11 | Token source and vocabulary? | (a) TS tokens generate CSS `linear()` at build; (b) hand-written CSS; vocabulary: duration/bounce vs stiffness/damping | (a) with duration/bounce: one source for CSS and JS, matches Apple | 02 Q2, Q3 |
| Q12 | Reduce Motion policy? | (a) Apple rule only: fades, no bounce, keep 1:1 drag; (b) plus a "less bounce, keep slides" tier | (a): HIG list and WWDC 219 agree | 02 Q8 |
| Q13 | Native scroll or custom scrolling? | (a) native everywhere, rubber band only for sheets and custom scrollers; (b) emulate iOS bounce on all engines | (a): native already matches; Firefox/macOS bounces on its own | 02 Q7, Q14 |
| **Fonts** | | | | |
| Q14 | Font story? | (a) tokens plus system stack only; (b) (a) plus optional Inter package; (c) (a) plus docs recipe | (a), with (b) later: SF cannot be embedded or served | 04 Q1; 01 Q13 |
| Q15 | Type unit, Dynamic Type equivalent and metrics base? | (a) rem tokens only; (b) rem plus `--text-scale`; iOS 17 pt or macOS 13 pt body chosen by theme | (b): per-style letter-spacing curve is U-shaped, one multiplier is approximate | 04 Q2-Q4, Q9; 01 Q8 |
| **Icons** | | | | |
| Q16 | Icon source? | (a) bring-your-own icon API only; (b) small in-house subset (about 50-100 glyphs) plus registry; (c) default open set (Phosphor/Lucide) | **Owner chose Tabler Icons as the supported set (2026-12-13), no own set in the first release (doc 13).** Original note: (b) with registry: SF Symbols barred; Framework7 Icons risky | 04 Q5, Q6; 05 Q7; 13 |
| Q17 | Icon animation scope? | (a) CSS/WAAPI presets; (b) plus path morph for hero icons; (c) plus Lottie/Rive adapter | (a) core, (b) few icons: zero runtime; CSS `d` unsupported in Safari | 04 Q7 |
| **Component strategy** | | | | |
| Q18 | Wrap native inputs or rebuild? | (a) wrap and restyle select/date/color/range; (b) full custom; (c) per control | (a) where mobile pickers and a11y win; custom loses autofill, IME | 05 Q2, Q14 |
| Q19 | Form integration and framework wrappers? | (a) all value controls form-associated from day one with a controlled-value event contract; (b) later | (a): ElementInternals is safe from Safari 17.4 | 05 Q13; 06 Q13 |
| Q20 | Sheet, gesture and router scope in v1? | (a) JS pointer-driven detents and swipe features with keyboard alternatives; (b) scroll-snap sheets; (c) desktop first, touch later; router: built-in vs events only | (a) for physics (scroll snap cannot be tuned); events only for router | 06 Q7, Q9, Q10; 02 s3.4 |
| **Browser/webview support floor** | | | | |
| Q21 | Minimum browser versions? | (a) Safari 26.2 / Chrome 135 / Firefox 147; (b) older with fallbacks; (c) require 27.x features | (a): popover, anchor, `commandfor`, `field-sizing` need no fallback; 27.3 features as enhancement only | 01 Q18; 02 Q13; 03 Q18; 05 Q3, Q17; 06 Q3, Q18 |
| Q22 | Which webviews are first-class; is Linux WebKitGTK degrade-to-opaque OK? | (a) Chromium, WebView2, WKWebView first-class, WebKitGTK degraded; (b) all four equal; (c) Chromium and Safari only | (a): WebKitGTK status of anchor, scroll-driven, popover unverified (View Transitions verified since 2.46), GPU flaky; set a minimum version. Owner wants a WebKitGTK test of the prototypes first | 02 Q4; 03 Q4; 06 Q19; 04 Q10 |
| **Naming and packaging** | | | | |
| Q23 | Tag prefix and naming style? | (a) neutral `hig-`; (b) distinct product prefix; (c) mirror Apple names | (b): `hig-` may imply endorsement; avoid Apple marks; 07 already used `ls-` | 05 Q1; 06 Q1; 01 s7 |
| Q24 | Package layout? | (a) core plus opt-in packages (effects, fonts, icons, recipes); (b) single bundle; (c) per-component | (a) | 04 s2.3; 06 Q13; 07 Q1 |
| Q25 | Theming surface? | (a) accent only; (b) accent plus display font plus shape tokens; explicit light/dark override: docs-only or product | (a) with optional display font; override only for docs | 01 Q3, Q11; 01 s7 |
| Q26 | Who signs off the legal reading? | (a) counsel before v1; (b) design around grey zones (keyword fonts, no SF Symbols, no Remix); (c) accept as read | (b) plus (a) for Electron-on-macOS | 04 Q8, Q11-Q15; 01 Q13 |
| **Measurement route** | | | | |
| Q27 **PARTLY DECIDED** | How to get real metrics and motion values, and may provisional third-party values ship meanwhile? | (a) Figma 27 kit via REST token; (b) probe app on iOS 27 simulator and macOS 27; (c) 240 fps device recordings; (d) ship labelled provisional tokens | **Route decided 2026-12-13:** sizes from the Figma 27 kit via API (done, doc 10), motion from high frame rate device recordings (owner has no Mac). **Still open:** may provisional third-party values ship meanwhile (d)? | 01 Q17; 02 Q10, Q15; 05 Q5, Q19; 06 Q17; 10 |
| **Build vs adopt** | | | | |
| Q28 **DECIDED** | Build new, adopt, or fork? (08 fact-checked 2026-12-13) | (a) build new, borrow ideas and pieces; (b) Ionic plus ios27 theme; (c) build on GlassKit Elements; (d) use glassy-liquid as the glass and spring layer and build the remaining about 40 HIG components on it (08 Q8) | **Decided 2026-12-13: build our own library.** The owner looked at all candidates and rejected them as half implementations; no adoption or fork (research favoured (a) too) | 08 s0, s4-5, s7.4, Q1, Q8 |
| Q29 | Depend on one-maintainer projects or copy and own? Copy shader/displacement code? | (a) copy and own with licence notices; (b) runtime dependency; (c) derive own from public formulas | (c)/(a): ybouane, kube.io, OGL have no clear licence file; liquid-gpu has no licence and derives constants from a private UIKit extraction, so nothing can be copied from it (08 Q9) | 08 Q5, Q9; 03 Q10, Q19; 07 Q10, Q17 |
