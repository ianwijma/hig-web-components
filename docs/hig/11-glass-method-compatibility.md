# 11 - Glass method compatibility: testing three owner claims

Checked 2026-12-13. Tags: **verified [S#]** (source opened today, URLs in the list at the end), **from repo doc (file)**, **inference**, **unverified**. No decisions here. Builds on [07](./07-webgl-effects.md), [03](./03-materials-liquid-glass-web.md), [09](./09-glass-renderer-architecture.md), [README s4](./README.md).

## 0. Verdicts

| # | Claim | Verdict | One line why |
|---|---|---|---|
| 1 | "WebGL is well supported everywhere" | **Partly true** | The API: yes, 97.5% global (S1). As a glass method: no. It cannot read the pixels behind it (07:42), and only Chrome/Edge 157+ can pull DOM into a canvas. |
| 2 | "WebGL was one of the fastest" | **Partly true** | No published source ranks the three. Our first numbers came from software rendering (SwiftShader, no GPU). Real-device runs in [12](./12-benchmark-results.md): tie with CSS on desktop (both 64+), yes on Android (48 vs 16 surfaces), yes on iPhone (64+ vs 12, 1 repetition). Only over a declared backdrop; 60 Hz cap, Full app test ran once on iPhone only, no live-content WebGL on iPhone. |
| 3 | "Therefore always WebGL" | **False** | The premise fails on Safari, Firefox, WebKitGTK and Electron stable for live page content. CSS is the only method in every engine. |

## 1. Claim 1a: WebGL as an API

| Fact | Value | Source |
|---|---|---|
| WebGL1 global support | 97.53% (caniuse `usage_perc_y`). Note: "dependent on GPU support and may not be available on older devices" | verified [S1] |
| WebGL2 global support | 97.26%. Chrome 56, Edge 79, Firefox 51, Safari 15, iOS Safari 15, Samsung 7.2 | verified [S2] |
| WebGL1 first versions | Chrome 9, Firefox 4, Safari 5.1, iOS Safari 8, Android WebView 4.4.3 | verified [S15] |
| Telemetry (Web3D Survey, date and sample size not stated) | WebGL 98.05%. Windows 99.13, macOS 97.53, **Linux 87.42**, Android 99.21, iOS 98.85. Safari 96.29, Firefox 97.77, Chrome 97.88. WebGL2: Linux 87.16. 4.87% of reports "may run with reduced performance" (not explained) | verified [S4][S5]; method unverified |
| Electron / WebView2 | Chromium engines, same API as Chrome. Per-webview failure rates: no source found | unverified |
| WKWebView / iOS | Same WebKit as Safari. All iOS browsers must use WebKit (App Store rule 2.5.6, EU/Japan entitlement exception) | verified [S14] |
| WebKitGTK | WebGL build option ON, GPU process ON. WebGL2 on a real Linux box: not checked | from repo doc (07:164) |
| Android WebView | WebView 4.4.3+ for WebGL1; Chrome WebView ships html-in-canvas from 157 | verified [S15]; from repo doc (07:28) |
| GPU blocklist | Chromium `software_rendering_list.json` has 83 entries (old Mesa, nouveau, old Intel/NVIDIA drivers, Android without separate GPU process). Some disable all GPU, some only WebGL/WebGL2 | verified [S10] |
| Software fallback | Chrome deprecates the automatic SwiftShader fallback: "WebGL context creation will soon fail instead of falling back". Console warning since Chrome 130. Opt-in: `--enable-unsafe-swiftshader` | verified [S6][S7] |
| How many users hit it | Chrome's own figure: SwiftShader backs about 2.7% of WebGL contexts, desktop only, mostly older Windows. API owners said about 0.5% of page loads and "high risk" | verified [S6] (Feb 2025 messages) |
| Removal status today | Not approved at the last visible message (2025-02-26). Later replies not readable. A search snippet says a Chrome engineer said in Jan 2026 there are "no plans" to remove it on Windows (WARP) | verified [S6][S9]; current status **unverified** |
| Remote desktop / VM / enterprise | Firefox bug: backdrop-filter "extremely laggy" without GPU, e.g. remote desktop; reporter says Chromium 140 is fine (open, UNCONFIRMED). WebGL in these setups: no source | verified [S17] (single report) |
| Context loss | Must handle `webglcontextlost` (GPU out of memory, among other causes) | verified [S12] |
| Context limits | Chromium 16 desktop / 8 Android / 4 per worker; WebKit 16; Firefox 1000 | from repo doc (07:154) |
| Electron GPU off | `app.disableHardwareAcceleration()` exists. `getGPUFeatureStatus()` shows `chrome://gpu` state | verified [S13] |
| Feature test | `getContext("webgl", {failIfMajorPerformanceCaveat:true})` returns null when "no hardware GPU is available" | verified [S11] |

Reading: the API exists in about 97-98% of sessions. The gap is concentrated on Linux (about 87%) and on software or blocklisted GPUs, which is exactly Tauri-on-Linux and VMs.

## 2. Claim 1b: WebGL as a glass method (getting the pixels behind)

| Way to get the backdrop | Support today | Limits | Source |
|---|---|---|---|
| html-in-canvas | Chrome/Edge/Android/WebView 157+ (stable 2026-11-03/05). **Electron stable no** (45.7 = Chromium 156). WebView2 Evergreen yes, Fixed-version maybe not. Safari: Technology Preview only, pref default false; WebKit position "support" (closed 2026-12-07). Firefox: no position ("Needs proposed position"), concerns raised. WebKitGTK/WKWebView no | Draws only `drawable` descendants of the canvas. The app root must move inside the canvas. No content behind it. Spec not merged (whatwg/html#11588). Cross-origin iframe/img excluded. No cost numbers in Chrome's post | from repo doc (07:28-36); verified [S16] (no cost data) |
| App-supplied backdrop texture | Every engine with WebGL | Only what the app draws into the canvas (image, video, gradient). Page text and live UI under the glass do not bend | from repo doc (07:79-89, 09:38-44) |
| DOM raster libs (SnapDOM, html-to-image, html2canvas, own rasteriser) | All engines, with bugs (Safari foreignObject filter bug 313914) | Snapshot, goes stale; async; cross-origin needs CORS. One vendor point: about 35 ms vs 3 ms on a small card | from repo doc (07:54-64) |
| Element/Region Capture | Chrome desktop 132 / 104 only. Not Safari, not Firefox | Needs a permission prompt in browsers. Electron can grant silently; untested | from repo doc (07:70-71) |
| Native capture (`capturePage`, WebView2 CapturePreview, WKWebView snapshot) | Per host | Async image, not per frame, captures the glass itself | from repo doc (07:72-75) |

### Support matrix: glass over arbitrary live page content

Cells: works / works with condition / no. "Live" = refracts or blurs what is really behind the glass, updated every frame.

| Method | Chrome/Edge | Electron stable | WebView2 | Safari / iOS / WKWebView | Firefox | WebKitGTK | Global share |
|---|---|---|---|---|---|---|---|
| CSS `backdrop-filter` (live) | works, 76+ | works | works | works, 18+ (prefixed 9-17) | works, 103+ | works with condition: 2.30+, needs GPU/dmabuf | 97.21% [S3] |
| SVG lens `backdrop-filter:url()` (live) | works (secondary) | works with condition: untested in Electron | works with condition: untested | **no** (bug 245510 open, PRs under review) | **no** (bug 1961378 open) | no (WebKit, same as Safari) | no caniuse figure; Chromium only, share unverified |
| WebGL, app-moved root via html-in-canvas | works, 157+ | **no** (Chromium 156) | works with condition: Evergreen only | no (STP only) | no | no | n/a, not on caniuse |
| WebGL, declared backdrop (not page content) | works | works | works | works | works | works with condition: real GPU | 97.53% / 97.26% [S1][S2] |
| WebGL, DOM snapshot (static) | works | works | works | works with condition: foreignObject bug | works | unverified | same as above |

Sources: CSS row [S3][from repo 03:72,121]; SVG row [S20][S19][S21], Chromium-only claim is secondary (kube.io, svgwg#1142 says "Chromium may render some cases"); html-in-canvas row [from repo 07:28-36].

**Answer to "arbitrary live page content":** with WebGL, no engine can do it behind the glass today. The closest is Chrome/Edge/WebView2 157+ with the app root moved into the canvas. Live behind-glass works with CSS in every engine, and with SVG lens in Chromium only.

## 3. Claim 2: relative cost

| Method | What is known | Idle cost | Source |
|---|---|---|---|
| CSS `backdrop-filter` blur | Runs in the compositor on the GPU. Cost grows with area and radius (per-pixel convolution: "the bigger the image or the bigger the blur radius, the more costly"). That article is about `filter: blur`, not backdrop; same model, not measured for backdrop. web.dev: "may harm performance. Test it". Firefox: open bugs, animated backdrop about 2x Chrome GPU on one Linux box (40% vs 20%, others could not reproduce) and laggy without GPU. Chromium 140 fine without GPU (reporter's claim) | Drawn only when content behind changes (inference from compositor scheduling, S25). Static glass over static page: no per-frame work | verified [S22][S23][S17][S18][S25]; engine-internal cost curve: **unverified** |
| SVG filter in `backdrop-filter` | Chromium builds the reference filter in the same path as other filters (`BuildReferenceFilter` carries a backdrop flag, no GPU/software branch in that file). Whether feDisplacementMap/feImage run on GPU raster or CPU: **not found**. Firefox: backdrop-filter is ignored when it would fall back to a blob image. Map must be regenerated on resize. Anecdotes only (wide panels, 800 px+ jank): no benchmark | Same as CSS when static | verified [S24][S19]; GPU vs CPU **unverified**; svgwg#1142 has no measurements [S21] |
| Full-screen WebGL fragment shader (blur passes + refraction) | Fragment cost scales with pixels x passes. MDN: render into a smaller back buffer to trade quality for speed. Intel: Kawase 1.5-3x cheaper than Gaussian, work at 1/2 or 1/4 size. `readPixels` to CPU stalls. `alpha:false` can cost on some platforms | **Not free** if an rAF loop runs; free only if the app renders on demand (repo rule, 07:161). iOS Low Power Mode throttles rAF to 30 fps (WebKit bug, 2020 thread; 2024 report; current status unverified) | verified [S12][S29]; Intel from repo doc (07:193); power draw: **no measurement found** |
| html-in-canvas upload | Chrome's post gives no per-frame cost; "main-thread work grows with every overlay". Snapshots happen on main-thread rendering updates; no compositor-threaded scroll yet | Paints on layout/style change or `requestPaint()` | verified [S16]; from repo doc (07:44-46) |
| DOM raster per capture | SnapDOM vendor point: about 35 ms (html-in-canvas engine) vs 3 ms (SVG engine), one small card | Capture once, redo on change | from repo doc (07:46,61) |

### What the project's fps numbers can and cannot say

- Source: all fps in docs 09 came from **software rendering, no GPU** (SwiftShader/llvmpipe; flags `--use-angle=swiftshader --enable-unsafe-swiftshader`), headless rAF capped at 60 Hz; Auto picked SVG at p90 about 17 ms. From repo doc (09:81-112).
- Hurt most by software rendering (inference, not measured): **WebGL**, because a multi-pass fragment shader over the whole canvas runs on CPU cores through a JIT'd emulator. Next, SVG and CSS blur, which also fall to CPU raster/compositing.
- On a real GPU all three are cheap at small sizes, so ranking can flip: WebGL cost tracks canvas pixels x passes, CSS/SVG cost tracks the glass area. Many small glass pieces vs one big pane may rank differently.
- Chrome's plan to drop SwiftShader fallback means the no-GPU case may have no WebGL at all, while CSS still renders (S6, S7).
- Verdict on the claim: **no published benchmark ranks these methods**. Our own real-device benchmark is in [12](./12-benchmark-results.md): WebGL ties CSS on desktop, wins on Android and iPhone, over a declared backdrop only (60 Hz cap; Full app test ran once, on iPhone only).

## 4. Claim 3: where "WebGL first" is right and where it fails

| Environment | WebGL-first right? | Why |
|---|---|---|
| Chrome / Edge 157+ desktop | Right, if the app accepts moving its root into the canvas | html-in-canvas is the only live DOM path (07:28) |
| Any browser, hero area with image/video/gradient the app owns | Right | Full refraction, dispersion, live video; context-limit safe with one shared canvas (07:79-89, 154) |
| Light layer (specular, shimmer, glow) over CSS blur | Right but optional | Needs no backdrop (07:91-102); CSS gradient is nearly as good |
| Shape morph/merge of glass outline | Right | SDF smooth-min beats CSS (07:206) |
| Electron on Chromium 157+ (Electron 46 beta = 160) | Right once stable ships it | Electron 45 stable = 156, no feature (07:34) |
| Safari, iOS Safari, WKWebView, Tauri macOS | **Fails** for live page content | No html-in-canvas in release Safari; only declared backdrops |
| Firefox | **Fails** for live page content | No position; Mozilla suggested a capture API instead (07:33) |
| Tauri Linux (WebKitGTK) | **Fails** | No html-in-canvas; GPU may be off; blur and 3D needs dmabuf (03:121, 07:164) |
| Electron stable today | **Fails** for live DOM | No html-in-canvas; capture routes untested |
| Android / iOS browsers | Mixed | Android Chrome has it from 157; context cap 8; battery and throttling matter; iOS has none |
| No GPU, VM, remote desktop, enterprise | **Fails** | SwiftShader fallback deprecated; CSS still works |
| Glass over glass (sheet over tab bar) | **Fails** | Prototype falls back from WebGL on overlap and inside the adopted root (09:110); ybouane: direct children only, no nesting (07:157); Apple: avoid glass on glass (03:63). Decided: G10-c, our WebGL keeps both surfaces on WebGL |
| Idle battery | **Fails** unless on-demand | rAF loop vs compositor-only CSS (S26: compositor props avoid layout/paint); no measured power numbers |
| Reduce Transparency | Neutral | `prefers-reduced-transparency` only in Chromium 118+, not Safari (03:77, S28); fallback to opaque CSS is needed whatever method |
| Text over refracted content | **Fails more** | WCAG 1.4.3 measures contrast against the background "in normal usage" (4.5:1 / 3:1) [S27]. Refraction makes the background vary per pixel; canvas is aria-hidden, text stays DOM (07:165). No source on how to test refracted contrast: unverified |
| Scroll sync | **Fails** | Canvas updates on main thread; html-in-canvas has no threaded scroll; lag unmeasured (07:44,159) |

## 5. What would change the answer

| Event | Effect | Status today |
|---|---|---|
| html-in-canvas in release Safari | WebGL live-DOM on iOS/macOS/WKWebView | STP only; WebKit position "support"; bug 316240 open (07:32) |
| Mozilla takes a position / ships | Firefox | No position (07:33) |
| Electron stable on Chromium 157+ | Electron and Tauri-style hosts | 46 beta = 160, stable date not found (07:34) |
| Spec merged (whatwg/html#11588) | Less API churn | Not merged (07:30) |
| An API that reads the backdrop behind a canvas | Would remove the "move root" cost | None exists in the explainer (07:42) |
| WebKit 245510 / Mozilla 1961378 fixed | SVG lens beyond Chromium | Open, PRs in review [S20][S19] |
| Chrome removes SwiftShader fallback | WebGL gone on no-GPU desktops | Deprecated, removal date unverified [S6][S9] |
| Real-GPU benchmark | Settles claim 2 | Done for 3 devices, see [12](./12-benchmark-results.md); Full app test and 120 Hz still open |

## 6. Open questions (no decisions)

1. Is "glass behind live page content" a requirement, or is "glass over app-supplied backdrops" enough for the WebGL path?
2. Is moving the app root into a canvas acceptable on Chrome/Edge 157+?
3. Which environments must be tested on real GPUs for the benchmark (Linux VM, Intel iGPU, mid-range Android, iPhone)?
4. Is the SwiftShader removal status in Chrome 159-162 known? (Blink thread was truncated.)
5. Do SVG feDisplacementMap/feImage rasterise on CPU or GPU in Chromium? Needs a trace or a Chromium source read.
6. What per-frame power does an always-on WebGL canvas cost vs idle CSS? Needs a measurement.
7. Does `backdrop-filter` blur on WebKitGTK without GPU hit the same slow path as Firefox? No source found.
8. How should text contrast over refracted content be tested and promised?

## Sources (opened 2026-12-13)

- S1 https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webgl.json
- S2 https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webgl2.json
- S3 https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/css-backdrop-filter.json
- S4 https://web3dsurvey.com/webgl  S5 https://web3dsurvey.com/webgl2
- S6 https://groups.google.com/a/chromium.org/g/Blink-dev/c/yhFguWS_3pM  S9 https://groups.google.com/a/chromium.org/g/blink-dev/c/TvNk-PJO2Sk
- S7 https://chromium.googlesource.com/chromium/src/+/refs/heads/main/docs/gpu/swiftshader.md
- S10 https://chromium.googlesource.com/chromium/src/+/refs/heads/main/gpu/config/software_rendering_list.json
- S11 https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/getContext
- S12 https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices
- S13 https://www.electronjs.org/docs/latest/api/app
- S14 https://developer.apple.com/app-store/review/guidelines/
- S15 https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/WebGLRenderingContext.json
- S16 https://developer.chrome.com/blog/html-in-canvas
- S17 https://bugzilla.mozilla.org/show_bug.cgi?id=1988728  S18 https://bugzilla.mozilla.org/show_bug.cgi?id=1769944
- S19 https://bugzilla.mozilla.org/show_bug.cgi?id=1961378  S20 https://bugs.webkit.org/show_bug.cgi?id=245510
- S21 https://github.com/w3c/svgwg/issues/1142
- S22 https://developer.chrome.com/blog/animated-blur.md.txt  S23 https://web.dev/articles/backdrop-filter.md.txt
- S24 https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/core/paint/filter_effect_builder.cc
- S25 https://chromium.googlesource.com/chromium/src/+/refs/heads/main/docs/how_cc_works.md (first 100k chars only)
- S26 https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count
- S27 https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html  S28 https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency
- S29 https://bugs.webkit.org/show_bug.cgi?id=215745 (seen via search result, page not opened: secondary)
