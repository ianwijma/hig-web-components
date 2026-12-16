# 09 · Glass renderer architecture (one component, swappable renderer)

Prototype: `prototypes/glass-switch/` (open `index.html` from file://). Target: iOS 27 / macOS 27 (decisions Q3).

## Verdict

- **Holds.** Each component exists once. It only knows `<glass-surface>`. The renderer swaps live and nothing is recreated.
- Switching mid-animation keeps all state: the open sheet, the tab in flight, the toggle and the menu. Checked by running, in 3 browser variants.
- The hard part is not the switch. It is **WebGL's backdrop**: a canvas cannot see the DOM behind it.

## The pieces

| file | job |
|---|---|
| `spring.js` | one spring solver + one shared rAF loop |
| `glass-core.js` | `<glass-surface>`, registry, frame loop, switching, auto-detect, bench, watchdog |
| `renderer-css.js` / `-svg.js` / `-webgl.js` | how glass is drawn, nothing else |
| `components.js` | button, toggle, tab bar, toolbar, sheet, menu: zero renderer code (grep-checked) |

## Renderer interface

```js
Glass.register({ name, probe(), attach(s), update(s, rect, p), detach(s),
                 covers?(s, rect), endFrame?(), everyFrame? })
```

- `p` = `{radius, tint, variant, press, blur, refraction, dark}`. The surface computes it; renderers never read attributes.
- `covers()`: can the renderer draw the true backdrop here? Only WebGL has it.
- `endFrame()`: WebGL draws all its surfaces in one pass on one shared canvas.

## How switching works

1. `Glass.use('svg')`, or `renderer="css"` on a single surface.
2. For each surface: `old.detach(s)`, then `new.attach(s)`, then mark it dirty.
3. The next frame calls `update()`. Elements, children, springs and state are untouched.
4. Per frame: when `covers()` is false for 10 frames, that surface steps down to the next renderer. It shows a `webgl→svg` badge and the page says why.

## WebGL backdrop sources

| source | where | what it sees |
|---|---|---|
| html-in-canvas | Chrome/Edge 157+ only (07:35) | live DOM, but the app root must be **moved inside** the canvas |
| declared backdrop | everywhere | an image, gradient or canvas scene registered by the app |
| neither | - | surface falls back (badge + notice), never wrong pixels |

## Selection ladder (Auto)

| # | step | reason |
|---|---|---|
| 1 | manual override (`?renderer=`, toggle) | user choice wins |
| 2 | reduced transparency / more contrast → CSS, opaque | accessibility beats looks |
| 3 | capabilities: blur, SVG url() (Chromium only, CSS.supports lies), WebGL2, software GPU, html-in-canvas | SVG lens only renders in Chromium (03:102-104) |
| 4 | backdrop coverage | WebGL is only a candidate if it can see what is behind |
| 5 | order by fidelity: webgl > svg > css | best look first |
| 6 | frame-time bench, ~30 frames each, p90 ≤ 20 ms | first that passes wins |
| 7 | watchdog: p90 > 28 ms for 2 s → one tier down | never steps up by itself |

## Auto-pick (G11)

`configure({ autoPick: true })` is all an app does (D: G11-a). Core then loads the helper with a dynamic `import()`: a separate chunk, downloaded only when the setting is on. `autoPick: false` or `resetConfig()` stops it and `auto` is CSS again.

| part | rule |
|---|---|
| scope | Only surfaces set to `renderer: auto`. A surface set to `webgl` or `svg` by hand is never changed, not by the bench and not by the watchdog (D: G11-b, Q30). |
| accessibility | A surface with reduced transparency or more contrast gets CSS and is left out of the bench (ladder step 2). |
| bench | Starts one frame after the first `auto` surface connects, on a visible page. Only methods that are usable, allowed (WebGL needs coverage) and not yet measured are benched, in ladder order, stopping at the first pass. Each candidate draws the page's own surfaces: 5 warm-up frames, then 30 measured. Every measured frame redraws each surface, so a still page still pays the cost. p90 ≤ 20 ms passes; none passes → CSS (D: G11-c). |
| stall | A warm-up frame never counts as a stall. A measured frame over 1 s on a visible page is a stall: the candidate gets one retry per page load; a second stall counts as too slow (fail, cached) and the bench moves on. |
| aborted bench | The page is hidden at any point during a candidate: back to CSS, nothing cached for it. It resumes on `visibilitychange` to visible only, never on input or scroll. (Waiting for a first `auto` surface in view may re-check on scroll or resize; that is not a retry.) |
| coverage | Coverage = "WebGL would really draw this surface now". It uses the WebGL renderer's own eligibility rule (`glass/webgl-eligibility.ts`, shared, so the two cannot drift): `webglBackdrop` is not `none`, html-in-canvas is supported when asked for, and the source is declared AND ready (image or video loaded, size known). A backdrop that is not ready is uncovered. WebGL is a candidate only if it covers every `auto` surface in view (in view means what the renderer's own `IntersectionObserver` reports: one observer shared by the renderer and the helper (`glass/in-view.ts`, `root: null`, a 25% margin, so scroll containers clip too, `display: none` is out and a rendered zero-size surface is in), and over its scope's box (`webgl-eligibility.ts`). The helper waits until every relevant surface has its first report, and a changed report re-checks coverage. A surface outside its scope's box is not in view and is not counted) and the in-view `auto` surfaces plus the in-view surfaces whose resolved `renderer` is `webgl` (area, `configure()`, attribute) fit `webglMaxSurfaces`. The result reports `covered` and `total` (D: G11-d). A webgl measurement taken while a tracked in-view surface was not really on WebGL is inconclusive: no cache entry, the bench goes on. |
| cache | `localStorage` key `glass-auto-pick`: `{ v: library version, ua: user agent, outcomes: { webgl?: { o: 'pass' \| 'fail', t: ms epoch }, svg?: { o, t } } }`; a missing entry is "not measured". A different version or user agent, junk, the old single-method format or no storage is empty outcomes and never throws. Each outcome is written, with its time, when its candidate ends. A load uses the first method in ladder order that is usable, allowed and cached as `pass`; a usable, allowed method with no outcome is benched; `fail` is skipped. A page without WebGL (not registered, or no coverage) benches svg once and caches it; a later page with WebGL benches only WebGL. |
| fail expiry (G11-g) | A cached `fail` is measured again after 7 days, so the bench runs again and that visit may flash for about 1 second (D: G11-g). The time is kept per method, so refreshing one method does not extend another. It applies to a bench fail and to a watchdog step-down fail alike. A `pass` never expires. Expiry is checked only when the outcomes are read at load, so a fail never flips back within a page visit ("never up" holds). An old plain `'fail'`, or a fail with a missing, junk or future time, counts as not measured (it is benched again); an old plain `'pass'` is kept as a pass. |
| speed limits (G11-f) | The limits are fixed: 20 ms (bench p90) and 28 ms (watchdog p90). They do not follow the screen's refresh rate. At 50 Hz a frame is 20 ms, so the bench p90 sits at or above the limit: a screen at 50 Hz or below can end on CSS (D: G11-f). Nothing adapts to it. |
| repeat bench (G11-h) | Known: when WebGL cannot use the page's backdrop image (for example a cross-origin image without CORS) or the material tokens are missing, the bench runs again on every load. It is not remembered per page (D: G11-h). The developer fixes it by serving the image with CORS or from the same origin, and by loading the material tokens. |
| cached WebGL, no coverage | The page uses the next method down (benching it once if it has no outcome). WebGL's outcome is not touched: coverage is a fact about the page, not about the device. |
| watchdog | Samples frames (own rAF) only while an activity window is open (2.5 s after scroll, wheel, pointer, touch, key or resize), or the glass frame loop is running (surfaces that draw every frame, or a live backdrop), or the last frames are slow (p90 > 28 ms: sampling goes on until they recover or step down). An idle page keeps no frames alive; a hidden page resets and stops. Ring of 60 frame times, at least 30 needed, idle gaps of 1 s or more are ignored. p90 > 28 ms for 2 s → one method down. The method it left is cached as `fail`, so the next load does not start there. It never steps up, within a visit or across loads. |
| coverage lost | While WebGL is benched or picked, coverage is re-checked when an `auto` surface connects, on scroll and resize (once per frame at most), and on config or backdrop changes. A failure while benching makes the WebGL candidate inconclusive (no outcome) and the bench moves on; while watching it steps down to the next allowed method. No cache write, and WebGL is not tried again in that visit. |
| surfaces held | A surface is dropped when it disconnects (whatever the pick) or when its resolved `renderer` is not `auto` any more. Nothing is polled. |
| result | The result (method, covered, total) stays internal (D: G11-e): no public event or getter, and the test-only `getAutoPickResult` is not exported from any public entry. |

## Owner hypothesis: "always WebGL, SVG when no GPU, CSS last"

| part | facts say |
|---|---|
| always WebGL | **No.** Outside Chrome/Edge 157+ WebGL cannot see live DOM. On Safari, Firefox, WebKitGTK and Electron it only works over declared backdrops. |
| SVG when no GPU | **Partly.** SVG exists only in Chromium. Without a GPU it still costs per pixel. Here (SwiftShader) it passed the bench; that is one machine. |
| CSS last | **Yes for looks, no for order.** CSS is the only method in every engine. It comes first for accessibility and is the only fallback on Safari, Firefox and WebKitGTK. |
| better rule | WebGL where the backdrop is known **and** a GPU exists; else SVG on Chromium; else CSS. Bench and watchdog decide the rest. |

## Support matrix

M = measured here (software GL, SwiftShader). R = research (doc:line). ? = unknown.

| method | Chromium / Electron | WebView2 | Safari / WKWebView | Firefox | WebKitGTK |
|---|---|---|---|---|---|
| CSS blur, GPU | R yes (03:72) | R yes (03:119) | R yes, 18+ (03:72) | R yes, 103+ (03:72) | R yes, 2.30+ (03:121) |
| CSS blur, no GPU | M renders (Chromium), not benched | ? | ? | ? | R slow (03:121) |
| SVG lens, GPU | R yes (03:102); Electron ? (03:118) | ? (03:119) | R no, bug 245510 (03:103) | R no, bug 1961378 (03:104) | ? (03:89) |
| SVG lens, no GPU | M ok, bench passed (Chromium 159/160) | ? | n/a | n/a | n/a |
| WebGL, declared backdrop, GPU | R yes (07:154) | R yes | R yes (07:177) | R yes (07:177) | R yes if GPU on (07:164) |
| WebGL, live DOM (html-in-canvas) | M yes in CfT 160; Electron no (07:34) | R 157+ (07:35) | R no (07:32) | R no (07:33) | R no (07:36) |
| WebGL, no GPU | M runs, flagged "no GPU", dropped by Auto | ? | ? | ? | R GPU may be off (07:164) |

Chromium 156 had no html-in-canvas. We tested Chromium 159 with the feature switched off to match it.

## Measured sizes

| file | lines | bytes | gzip |
|---|---|---|---|
| spring.js | 51 | 2 000 | 856 |
| glass-core.js | 269 | 15 329 | 5 926 |
| renderer-css.js | 56 | 3 325 | 1 400 |
| renderer-svg.js | 96 | 6 022 | 2 614 |
| renderer-webgl.js | 384 | 26 533 | 9 206 |
| components.js (6 components) | 255 | 16 537 | 4 889 |

- Per component, in lines: button 33, toggle 45, tab bar 52, toolbar 10, sheet 55, menu 49. The page shows these live.
- The cost of a renderer is paid once, not per component. WebGL is the largest by far.

## How hard for the real library

| part | effort | risk |
|---|---|---|
| core + surface + switching | low (~1 week) | low; the prototype shows it works |
| CSS renderer | low | low |
| SVG renderer | medium | medium; Chromium only, maps per size |
| WebGL renderer | high (3-5 weeks) | **high**: backdrop sources, glass on glass, context loss, adopted DOM affects a11y, focus and scroll |
| auto-detect + bench + watchdog | medium | medium; a bench at startup flashes and costs ~1 s |
| test matrix (5 engines x GPU/no GPU) | medium | high; needs real devices, not covered here |

## Rough edges in the prototype

- Overlapping glass (sheet over tab bar) and glass inside the adopted live root fall back from WebGL. **Decided: G10-c** for our renderer: overlapping surfaces both stay on WebGL; the top one does not refract the one below.
- Benchmark numbers above come from software rendering, not a real GPU. Auto picked SVG with a p90 of about 17 ms.
- Real-device results are in [12](./12-benchmark-results.md). "WebGL is the fastest": tie with CSS on desktop (both 64+ surfaces), yes on Android (48 vs 16), yes on iPhone (64+ vs 12, 1 repetition). Holds only over a declared backdrop. Limits: every run capped at 60 Hz, Full app test ran once on iPhone only, live-content WebGL not available on iPhone.
- Headless rAF is capped at 60 Hz, so this bench cannot tell the tiers apart well.
- html-in-canvas moves the app DOM into the canvas. This is invasive.

## Open questions (not decided)

- QUESTION: Ship WebGL at all in v1, or CSS + SVG first and WebGL later? Suggested: CSS + SVG first.
- QUESTION: May the library move app DOM into a canvas (html-in-canvas), or only use declared backdrops? Suggested: declared backdrops only, html-in-canvas opt-in.
- QUESTION: Should Auto run a visible startup benchmark, or use capability rules plus the watchdog only? **Decided: G11-c**, a benchmark on the page's own `auto` surfaces (about 30 frames per method, a flash of about 1 second on the first visit), plus the watchdog. It runs only when the app sets `autoPick`.
- QUESTION: Is glass on glass (sheet over tab bar) required in WebGL, or is falling back acceptable? **Decided: G10-c**, both surfaces stay on WebGL. Related, **decided: G10-b**: the 16-surface cap counts only surfaces in view; extras silently use CSS.
