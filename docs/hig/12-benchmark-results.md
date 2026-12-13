# 12 Glass benchmark results (4 runs, 3 devices)

Data, all 2026-12-13: desktop Chrome 158 on Linux (upload), Android 10 Chrome 158 (upload), iPhone (Brave = WebKit, pasted by hand), plus the earlier desktop and iPhone runs (Section "Earlier runs").
Tool: `prototypes/glass-bench/analyze.py` (`python3 -I analyze.py A=file.json B=file.json`).
Charts: `img/12-ramp-surfaces.svg` (max surfaces at 60 fps, main chart), `img/12-benchmark-p95.svg` (earlier fixed matrix, p95 at 12 surfaces).

## Verdict

| Owner claim | Desktop | Android | iPhone |
|---|---|---|---|
| WebGL is the fastest | **Tie with CSS** (both hold 64, the top level). Medium | **Yes, 3x CSS** (48 vs 16 surfaces). High | **Yes** (64+ vs 12). Medium (1 repetition) |
| WebGL is the best supported | **No** | **No** | **No** |

- "Fastest" holds for WebGL **over a declared backdrop** (a known image behind the glass). It is not shown for live page content.
- WebGL live DOM: Android 48 vs CSS 16 (yes), desktop 48 vs CSS 64+ (no), iPhone not supported.
- "Best supported" fails: CSS finished every test on every device. WebGL missed the blur ramp everywhere, failed its second repetition on iPhone, and live DOM is missing on iPhone.
- Confidence "high" = 2 repetitions agree and the gap is 3+ ramp steps. Android declared 48 vs CSS 16 fits this.

## Strongest findings

For WebGL:
1. **iPhone surface ramp (clear evidence).** CSS: 60 fps to 12 surfaces, 51 fps at 16 (p95 24 ms), fails at 24 (47 fps, 26 to 28% dropped). WebGL declared: 60.0 fps and p95 17 ms at every level to 64. Both CSS repetitions agree.
2. **Android surface ramp.** WebGL declared 48, live 48, CSS 16, SVG 4. Both repetitions agree for every method. At 64 declared falls to 45 fps; CSS already drops at 12 (58 fps, 3% dropped).
3. WebGL GPU cost is tiny on desktop: 0.11 to 0.18 ms per frame (timer query), even at 64 surfaces.

Against WebGL:
1. Desktop: CSS holds 64 surfaces too (62 fps at 64, 2.0 to 2.9 ms script). No win for WebGL; the 60 Hz cap hides any gap.
2. WebGL costs main-thread time: desktop 13.4 to 13.8 ms per frame at 64 surfaces (CSS 2.0 to 2.9); Android 12.8 ms at 48; iPhone 0.7 ms at 1 surface rising to 4 to 6 ms at 32 to 64. CSS: 0.0 to 0.6 ms on phones.
3. WebGL live DOM is worse than declared on desktop (48 vs 64+) and equal on Android.
4. WebGL blur ramp did not run on any device (time cap). WebGL clamps blur at 28 px.
5. iPhone WebGL area ramp stopped at 50% (70% was a setup error, not a limit). The iPhone WebGL repetition 2 failed at setup in all dimensions.

SVG: worst or equal to CSS everywhere. Desktop 16 surfaces (fails at 24: p95 33 to 35 ms). Android 4 (fails at 8: 44 fps, p95 33 to 50 ms). On iPhone SVG equals CSS because WebKit does not render SVG filters in backdrop-filter; treat those numbers as plain blur.

## Surface ramp: most surfaces at 60 fps

| Device | CSS | SVG | WebGL declared | WebGL live |
|---|---|---|---|---|
| Desktop (60 Hz) | 64+ | 16 | 64+ | 48 |
| Android 10 (60 Hz) | 16 | 4 | 48 | 48 |
| iPhone (60 Hz cap) | 12 | 12 (plain blur) | 64+ (rep 1 only) | not supported |

"64+" = never broke at the top level (stop = "top"). The real limit is unknown.
Fail level: Desktop SVG 24, live 64. Android CSS 24, SVG 8, WebGL 64. iPhone CSS and SVG 24.

## Other dimensions (4 surfaces)

| Device | Glass area, CSS / SVG / WebGL | Blur radius, CSS / SVG / WebGL |
|---|---|---|
| Desktop | 90% / 90% / 90% (nothing broke) | 64 px / 64 px / not run |
| Android | 90% / 70 to 90% (reps differ) / 90% | 64 px / 64 px / not run |
| iPhone | 90% / 90% / 50% (70% = setup error) | 64 px / 64 px / not run |

Area and blur do not separate the methods, except Android SVG at 50 to 90% (53 fps and p95 33 ms at 90% in rep 1).

## Environment of the two uploads

| | Desktop | Android |
|---|---|---|
| Upload | `20261213T170620pysg`, 39414 B, sha256 ok | `20261213T171134uv5m`, 36285 B, sha256 ok |
| Export ver, sections | 3: ramp, headroom, visual. No fixed matrix, no Full app, no overhead | same |
| GPU | string masked ("Brave"), class real | masked ("Brave"), class real |
| Refresh, DPR | 59.88 Hz (cap flag "possible-60"), 1 | 59.88 Hz (same flag), 2.25 |
| Viewport, cores, memory | 2320x1289, 4, 8 GB | 448x775, 9, 8 GB |
| Max texture | 16384 | 8192 |
| GPU timer query | yes | no |
| Keep awake | video fallback (Wake Lock blocked) | same |
| Page hidden, fallback events | none, none | none, none |
| Ramps | 24 (2 reps x 4 renderers x 3 dims), 138 steps | 24, 125 steps |
| Stops | 16 top, 4 lost, 4 time | 11 top, 9 lost, 4 time |
| WebGL visual check (readPixels) | ok, both modes | ok, both modes |
| CSS and SVG visual check (human) | unanswered | unanswered |

Earlier runs: iPhone Safari engine (iOS 18.7, DPR 3, 440x756) and desktop Brave 158 (Linux). They had the fixed matrix only. At 12 moving surfaces iPhone WebGL held 60.0 fps (CSS 53.5, SVG 53.7); desktop SVG fell to 45.6 fps, CSS and WebGL declared tied at p95 20.8 to 20.9 ms.

## Newest iPhone run (pasted by hand)

Brave on WebKit, export ver 3, Apple GPU, DPR 3, 440x712, rAF capped at 60 Hz. Ramp only: no fixed matrix, no Full app, human visual check unanswered. Main-thread cost per frame: CSS 0.0 to 0.1 ms, SVG 0.6 to 2.4, WebGL 0.7 to 6.3. Not re-analysed with `analyze.py` (no file on disk).

## Full app test: first iPhone run

Upload `20261213T174834hghq`, analysed with `analyze.py`. Brave on WebKit (UA Safari 27.2.1, iOS 18.7 as reported by UA), Apple GPU, DPR 3, 440x708, frames capped at 60 Hz. "Quick" preset only: 2 scene sizes, 20 s scripted timeline each, single run. Ramp and matrix not part of this run. Smooth = 90% of frames <= 20 ms.

| Scene | Renderer asked | Glass really drawn by it | fps | p95 ms | main ms/frame |
|---|---|---|---|---|---|
| 300 DOM / 8 glass (10 real, 7 visible) | CSS | 10 of 10 | 60 | 17.0 | 1.04 |
| same | WebGL (page DOM) | 0 of 10 | 60 | 17.0 | 1.07 |
| same | WebGL best case (wallpaper) | 2 of 10 | 60 | 17.0 | 1.47 |
| 1000 DOM / 40 glass (39 real, 10 visible) | CSS | 39 of 39 | 60 | 17.0 | 2.45 |
| same | WebGL (page DOM) | 0 of 39 | 60 | 17.0 | 4.46 |
| same | WebGL best case (wallpaper) | 2 of 39 | 60 | 17.0 | 5.23 |

Why WebGL drew so little (heaviest scene, page DOM mode):

| Glass surfaces | Count | Reason |
|---|---|---|
| Off screen | 29 | Not drawn, no cost |
| No declared backdrop under them | 4 | Fell back to CSS |
| Overlap a sibling glass surface | 6 | Canvas cannot sit between two glass layers |

Everything that fell back was drawn by CSS.

What it means:
- All three modes were smooth at 60 fps, but the WebGL rows are really CSS speed. This run says nothing about WebGL speed in an app.
- It shows a layout limit: in an app-like scene on WebKit (no html-in-canvas) WebGL could take only 0 to 2 of the visible surfaces; CSS carried the rest.
- The WebGL modes cost more main-thread time (4.5 to 5.2 ms vs 2.5 ms) while drawing almost nothing.

Limits: one run, quick preset only (bigger presets up to 3000 DOM / 400 glass not run), 60 Hz cap, the overlap count depends on this test scene's layout.

A second iPhone upload (`20261213T174941zg4r`) was a manual recording without ramp or app data; not used.

## What the data cannot say yet

- **Live page content.** All ramps use a test page; "declared" WebGL needs the backdrop told to it. Real pages (text, video, scrolling) are untested. The Full app test ran once, on iPhone only (quick preset; see "Full app test: first iPhone run"). Not run on desktop or Android.
- **120 Hz.** Every run was capped at 60 Hz, so a method needing under 16.7 ms looks equal to one needing 4 ms. A 8.3 ms budget is untested.
- **Older iPhone** and other Android or desktop GPUs.
- **Limits above 64 surfaces** for CSS and WebGL declared on desktop, and WebGL declared on iPhone.
- **Blur above 28 px for WebGL**, since the blur ramp never ran.
- **Correct drawing.** Only WebGL verified its output (readPixels). CSS and SVG were never confirmed by a human.
- **Surfaces really drawn vs fallback** (see caveats).

## Data-quality caveats

- 60 Hz cap on all devices; the page cannot read the real screen rate. "Top" results are capped by the test, not by the method.
- Desktop and Android timestamps jitter around 16.7 ms (p95 20.9 to 23.6 ms at idle-like load is jitter, not drops).
- Surfaces drawn vs fallback: no ramp step records it. The only signal is events and tags: no `fallback` or context-loss event in either file, and `segments` is empty (no fixed matrix). So "no fallback seen", not "all drawn". `analyze.py` has no per-step drawn count for ramps.
- Setup errors: iPhone WebGL "backdrop unknown" at 70% area; iPhone rep 2 failed everywhere. Desktop and Android had none.
- Android CSS showed first loss at 12 surfaces (3% dropped, p95 16.8) but the rule counts it as lost only at 24 (p95 33.4); 16 was labelled sustainable at p95 25.0 vs limit 25.0. Android WebGL declared 48 is also borderline (p95 25.1 ms at 64, 45 fps).
- Ramp steps are 2 s each; p95 rests on 100 to 120 frames.
- Desktop GPU string is masked; Android reports "Brave" as GPU too, so "real" rests on the class flag.
- iPhone SVG numbers are plain blur. SVG lens detection claims support on WebKit; wrong.
- `analyze.py` prints "no measurable difference" for both uploads and "confidence none". Its rule treats a tie among the top two methods as no winner even when CSS and SVG are 3 to 12 steps behind. Read its ranking lines, not the verdict line.
- n = 3 devices, 2 repetitions per ramp (iPhone WebGL 1), fixed order, not interleaved.

## Benchmark bugs found by real devices

1. WebGL repetition 2 fails at setup in all dimensions (iPhone). Being fixed.
2. WebGL area ramp: "backdrop unknown" error at 70% (iPhone), reported as a level, not as a setup error.
3. WebGL blur ramp never runs: suite time cap hits first on every device.
4. SVG lens detection says "supported" on WebKit (iPhone), where SVG filters in backdrop-filter do not render.
5. Ramp steps do not record how many surfaces were drawn vs fell back; `analyze.py` cannot report it.
6. `analyze.py` verdict says "no measurable difference" when only the top two tie; rank gaps below them are ignored.
7. GPU string is masked ("Brave") on Linux and Android Chrome.
8. Wake Lock blocked by permissions policy (video fallback used); not a failure.
9. Visual check for CSS and SVG is `wait` on every device (nobody answered).

## Proposed next steps

1. Fix bugs 1 to 5, then rerun iPhone, Android and desktop with the blur ramp for WebGL.
2. Raise the top surface level (96, 128) so CSS and WebGL declared on desktop and iPhone break.
3. Run the Full app test on desktop and Android, and the bigger presets on iPhone; also a live-content page on all three devices.
4. Run a 120 Hz iPhone (Low Power Mode off) and an older iPhone.
5. Interleave method order and repeat 3 times.
