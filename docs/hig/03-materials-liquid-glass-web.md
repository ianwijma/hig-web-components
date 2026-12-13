# 03 - Materials and Liquid Glass on the web

Research doc. Independently fact-checked 2026-12-13 (see "Verification log" at the end). Nothing built yet.

Status legend (every claim carries one):
- **[V]** = "verified (URL)": read in a primary source today (Apple JSON/transcript, MDN compat data, spec text, bug tracker API, repo API).
- **[S]** = "secondary (URL)": blog, article, bug-report comment or reporter claim. Plausible, not authoritative.
- **[U]** = "unverified, needs prototype": no source found or sources conflict. Do not treat as fact.

Earlier version of this doc used **[M]** (model memory). All [M] items were re-checked and re-labelled; none remain.

Primary data pulled 2026-12-13: Apple HIG Materials JSON, Adopting Liquid Glass JSON, SwiftUI Glass JSON, WWDC25 sessions 219 and 356 (full transcripts are on the Apple video pages), MDN browser-compat-data, web-features, caniuse, chromestatus, WebKit/Mozilla Bugzilla REST, GitHub/npm APIs.

## 1. What the effect is (Apple's sources)

Sources:
- [HIG: Materials](https://developer.apple.com/design/human-interface-guidelines/materials) [V] (JSON: https://developer.apple.com/tutorials/data/design/human-interface-guidelines/materials.json; page history: Liquid Glass guidance added 2025-06-09, updated 2025-09-09)
- [Adopting Liquid Glass](https://developer.apple.com/documentation/TechnologyOverviews/adopting-liquid-glass) [V] (JSON: .../tutorials/data/documentation/technologyoverviews/adopting-liquid-glass.json)
- [Liquid Glass overview](https://developer.apple.com/documentation/TechnologyOverviews/liquid-glass) [V] (JSON loads, short page)
- [Applying Liquid Glass to custom views](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views) [V] (JSON: .../documentation/swiftui/applying-liquid-glass-to-custom-views.json) and [SwiftUI Glass](https://developer.apple.com/documentation/swiftui/glass) [V] (page is a stub: variants `regular`, `clear`, `identity`, `tint(_:)`, `interactive(_:)`, plus `GlassEffectContainer`)
- [HIG: Color, Liquid Glass section](https://developer.apple.com/design/human-interface-guidelines/color) [V] (JSON: .../human-interface-guidelines/color.json)
- WWDC25 [Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/) and [Get to know the new design system](https://developer.apple.com/videos/play/wwdc2025/356/) [V]. Session numbers and titles confirmed from the page `<title>`. Full English transcript is embedded in the Apple page HTML (no mirror needed). Speaker names are not captured here.

### Two material families (HIG, paraphrased; all rows below [V] against the HIG JSON above)

| Family | Role | Layer |
|---|---|---|
| Liquid Glass | Controls and navigation (tab bars, sidebars, toolbars, popovers). Content scrolls beneath it. | Functional layer above content |
| Standard materials | Structure inside the content layer (blur + vibrancy + blending) | Content layer |

- Do not put Liquid Glass in the content layer. Exception: transient controls (slider, toggle knob) turn glass while active.
- Use glass sparingly in custom controls. Standard system components adopt it automatically.
- Standard materials, iOS: ultra-thin, thin, regular (default), thick. Thicker = more opaque = better text contrast. Choose by meaning, not by colour.
- macOS standard materials are purpose-named, with blending mode "behind window" or "within window".
- Vibrant system colours (label / fill / separator levels) go on top of materials. Quaternary level is poor on thin and ultra-thin.

### Liquid Glass variants (HIG)

| Variant | Behaviour | Use |
|---|---|---|
| Regular | Blurs and adjusts luminosity of what is behind it so text stays legible. Default. | Text-heavy: alerts, sidebars, popovers, most system components |
| Clear | Highly translucent. | Only over rich media (photo/video). Add a ~35% dark dim layer if content behind is bright. |

Appearance varies with user settings: preferred Liquid Glass look, Reduce Transparency, Increase Contrast, Reduce Motion. [V] (HIG Materials, same paragraph.)

WWDC25 219 [V] states what each accessibility setting does to the material (use this as the spec for our T0 floor and motion handling):
- Reduce Transparency: "makes Liquid Glass frostier and obscures more of the content behind it".
- Increase Contrast: "makes elements predominantly black or white and highlights them with a contrasting border".
- Reduce Motion: "decreases the intensity of some effects and disables any elastic properties for the material".
Source: https://developer.apple.com/videos/play/wwdc2025/219/ (transcript). Note this differs from the T0 plan below, which goes fully opaque on Reduce Transparency; Apple's "frostier" is an intermediate step. See new open question 13.

### Visual anatomy (all rows re-checked 2026-12-13)

| Property | Description | Status and source |
|---|---|---|
| Lensing | Primary way the material defines itself: warping and bending of light communicates presence, motion and form. Objects "materialize" by modulating the light bending and lensing instead of fading. Larger glass (menu from a toolbar button) gets deeper shadows, more pronounced lensing/refraction, softer light scattering. | [V] WWDC 219 transcript. Apple's own doc also says the material "blurs content behind it, reflects color and light of surrounding content, and reacts to touch and pointer interactions in real time" ([V] Applying Liquid Glass to custom views). "Content near the rim is displaced and magnified" was the earlier author's wording, not Apple's. |
| Highlights ("specular") | Light sources shine on the material producing highlights that respond to geometry; on interactions the lights move in space and travel around the material, defining its silhouette; in some cases they respond to device motion. | [V] WWDC 219. Apple says "highlights"; the word "specular" is not used in the transcript. Pointer-driven highlight is not stated for the rim (only touch/pointer for the interactive glow). |
| Adaptive tint / light-dark | Each layer continuously adapts to what is behind it. Small elements (nav bars, tab bars) flip light to dark. Larger elements (menus, sidebars) adapt but do not flip, because transitions would distract; they look more opaque. Symbols and glyphs on glass flip too. | [V] WWDC 219 and [HIG Color](https://developer.apple.com/design/human-interface-guidelines/color) ("system can adapt Liquid Glass between a light and dark appearance... more opaque in larger elements like sidebars") |
| Shadows | Shadow opacity rises or falls dynamically; more prominent as text scrolls underneath; more subtle over a solid light background. | [V] WWDC 219 |
| Interaction | Material "illuminates from within": glow starts under the fingertip and spreads through the element and onto nearby glass. Elements can also "lift up into Liquid Glass temporarily" on touch (slider/toggle knob). Reduce Motion disables "elastic properties". | [V] WWDC 219. "Bouncy scale" is not stated literally; "elastic/flexible" is. Exact spring curve: [U], needs measurement from a device. |
| Morphing | Glass morphs between controls/contexts; button to menu/popover; knob becomes glass during interaction. In SwiftUI, morphing happens inside a `GlassEffectContainer`, driven by container `spacing` and `glassEffectID`. | [V] Adopting doc, Applying Liquid Glass to custom views, WWDC 219 |
| Grouping/merging | Multiple glass views in a `GlassEffectContainer` render together for best performance, blend shapes when closer than the container spacing, and `glassEffectUnion` can force one merged shape at rest. | [V] Applying Liquid Glass to custom views, Adopting doc ("combine... to improve rendering performance") |
| No glass on glass | "Avoid overcrowding or layering Liquid Glass elements on top of each other" (Adopting); "always avoid glass on glass... use fills, transparency, and vibrancy" for elements on top of glass (WWDC 219). | [V] |
| Scroll edge effect | Obscures content scrolling beneath controls to keep them legible; system bars have it by default; custom bars register via `scrollEdgeEffectStyle` / `UIScrollEdgeElementContainerInteraction`. HIG: scroll edge effects "blur and reduce opacity of background content". WWDC 219: they "dissolve content into the background". | [V] Adopting doc, HIG Materials, WWDC 219. The earlier claim "replaces hard separators" is not stated in these texts: [U]. |
| Tint colour | Liquid Glass has "no inherent color", takes color from content behind. Optional colour for emphasis (primary action), applied to the background not the symbol, "sparingly", not on multiple controls. WWDC 219: tint "generates a range of tones mapped to content brightness underneath". Needs light/dark and increased-contrast variants (general HIG colour rule). | [V] HIG Color, WWDC 219 |
| Concentric shapes | Controls nest in rounded corners of windows/displays; WWDC 356 names three shape types: fixed (constant radius), capsule (radius = half the height), concentric (radius = parent radius minus padding). | [V] Adopting doc, WWDC 356 transcript |

## 2. Web techniques

Date-stamped support facts (all checked 2026-12-13 against machine-readable data):

- `backdrop-filter` basic: Baseline "low" (newly available) since 2024-09-16; web-features data [V] https://unpkg.com/web-features/data.json (feature `backdrop-filter`). Chrome 76, Edge 79, Firefox 103, Safari 18 (unprefixed), Safari 9 to 17 with `-webkit-` prefix [V] https://github.com/mdn/browser-compat-data/blob/main/css/properties/backdrop-filter.json. Global usage 97.21% [V] https://github.com/Fyrd/caniuse/blob/main/features-json/css-backdrop-filter.json (caniuse data, key `usage_perc_y`).
  - CORRECTED: the earlier line "Safari still needs `-webkit-`" (from one 2026 blog) is wrong for Safari 18+. MDN BCD and web-features both say unprefixed from Safari 18. Keep the `-webkit-` line only for Safari/iOS 9 to 17. Source of the wrong claim: [S] https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07 .
  - Firefox caveat [V] (BCD note): before Firefox 123 the property was not supported on systems with unknown GPU vendor.
  - "Baseline widely available" would start 2027-03-16 (30 months after the low date); until then it stays "newly available". Derived, not a source statement.
- `backdrop-filter: url(#svg)` (SVG displacement): see section 2.2.
- `prefers-reduced-transparency`: Chrome 118, Edge 118; Firefox 113 only behind pref `layout.css.prefers-reduced-transparency.enabled`; Safari not supported (WebKit bug 175497, status NEW, last change 2026-07-01). MDN flags it experimental/limited. [V] MDN BCD https://github.com/mdn/browser-compat-data/blob/main/css/at-rules/media.json and https://bugs.webkit.org/show_bug.cgi?id=175497 . web-features: not Baseline [V]. There is also a client hint header `Sec-CH-Prefers-Reduced-Transparency` (Chrome 119) [V] web-features. Earlier "Chrome 118/119+" is thus right: 118 for the media query, 119 for the hint.
- `prefers-contrast`: Chrome/Edge 96, Firefox 101, Safari 14.1; Baseline high since 2024-11-30 [V] web-features + BCD. `prefers-reduced-motion`: Chrome 74, Firefox 63, Safari 10.1 [V] BCD. `forced-colors`: Chrome 89, Firefox 89, Safari 16 but never matches `active` on Apple platforms [V] BCD (WebKit bug 225281). Implication: `forced-colors` is no use in WKWebView/Safari; Increase Contrast must come from `prefers-contrast`.

### 2.1 Technique matrix

Webview columns: Electron = Chromium, so same as Chrome. WebView2 = Chromium. WKWebView = Safari engine. Tauri Linux = WebKitGTK.

| # | Technique | Fidelity | Perf cost | Chromium (Chrome/Edge/Electron/WebView2) | Safari / WKWebView | Firefox | WebKitGTK (Tauri Linux) | Shadow DOM | Main pitfalls |
|---|---|---|---|---|---|---|---|---|---|
| A | `backdrop-filter: blur() saturate() brightness()` + tint | Frosted standard materials: good. Liquid Glass: poor (no lensing). | Medium; scales with area and blur radius. GPU. | Yes (76+) [V] | Yes: unprefixed from Safari 18, `-webkit-` for 9 to 17 [V] | Yes (103+) [V] | Supported since WebKitGTK 2.30 (bug 169988 FIXED 2020-08) [V], but see 2.3 | [U] Should work (a shadow host is just an ancestor in the flat tree) but no source found; prototype P3 | Nested backdrop-filter, backdrop root (2.4), clipping, legibility |
| B | Layered gradients + inset box-shadows (rim light, inner glow, top sheen) | Gives most of the "specular" look statically. No refraction. | Very low (paint only) [U: not measured] | Yes | Yes | Yes | Yes | Works [U: not tested, plain CSS in a shadow root is not in doubt] | Static light direction; looks fake without B plus A; many layers = heavy paint on huge areas |
| C | `mask-image` / `mask-composite` / border-image tricks (gradient border rim, feathered edge, gradient blur via stacked masked layers) | Good for rim light borders and progressive "scroll edge" blur | Low for borders; each stacked blur layer is a pass (author: costly at ~20 full-screen layers on mid-range Android) [S] [dev.to six ways](https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07) (not the "ladder" article, as previously implied) | Yes (`mask-composite` 120+) [V] | Yes (`mask-composite` 15.4+; `-webkit-mask` still fine) [V] | Yes (`mask-composite` 53+) [V] | [U] "Mostly" was unsourced; WebKitGTK version not checked | Works [U] | A mask on an *ancestor* makes that ancestor a backdrop root, so a descendant's backdrop-filter stops seeing content behind the ancestor ([V] MDN + spec). A mask on the glass element itself masks its own result, blur included (so blur fades with the mask): per spec step 2.1 and [S] dev.to six ways; mask hides border; banding at layer seams [U] |
| D | SVG `feDisplacementMap` (+ feSpecularLighting / feBlend) via `backdrop-filter: url(#f)` | Highest of the pure-CSS options: real edge lensing, chromatic split possible | High at large sizes; map must be pre-rendered per shape/size; rebuild on resize is costly [S kube.io] | **Yes** [S] (WebKit bug 245510 reporter, kube.io, several articles; no Chrome doc found) | **No** (WebKit bug 245510 open, see 2.2) [V] | Filter does nothing; reporter and Mozilla devs confirm (bug 1972363 dup of 1961378, open) [V]. "Surface goes fully transparent" is [S] dev.to only | [U] Not tested; no source. Assume no | [U] See 2.4: spec silent, no clean source; needs P3 | Chromium-only; load-order flash [S]; filter region clipping [S]; ID collisions [S]; kinks on large surfaces [S] |
| E | SVG filter on element via `filter: url(#f)` over a *copy* of the backdrop (clone of content, or `<foreignObject>`) | Same lensing, works in more engines in theory | High (duplicate DOM) [U: not measured] | Yes [S] (reporter screenshot, WebKit 313914) | Open WebKit bug: SVG filter does not apply to HTML in `<foreignObject>` in Safari only ([bug 313914](https://bugs.webkit.org/show_bug.cgi?id=313914), NEW, last change 2026-05-26) [V] | Reportedly yes [S] (same bug: reporter attached a Firefox screenshot where it works) | [U] | [U] Works but cloning across shadow roots is awkward | Backdrop must be duplicated and scroll-synced; not generic. **Variant that avoids the clone:** `filter: url(#f)` applied to the live content itself (lens moves over it). [S] [liquid-glass-web-react](https://github.com/PallavAg/liquid-glass-web-react) (MIT) claims this works in Chrome, Safari, Firefox; not evaluated, treat as [U] until P2 |
| F | WebGL/WebGPU shader over a captured backdrop | Best: physical refraction (Snell), dispersion, adaptive tint | High; one author caps 30 fps and pauses off-screen [S] [dev.to ladder](https://dev.to/dimonb19a/liquid-glass-needs-a-ladder-394j) | Yes [U: no per-engine test] | Yes (WebGL) [U] | Yes [U] | WebGL ok; needs GPU [U] | Canvas works in shadow DOM [U] | Needs the backdrop as a texture (see G); canvas sits outside layout; a11y/text selection; dependency |
| G | html-in-canvas (`drawElementImage` etc.) to feed F | Would give live DOM as texture | Medium-high [U] | **Shipped in Chrome/Edge 157 (stable 2026-11-03 / 2026-11-05); CORRECTED 2026-12-13 after cross-check with doc 07.** Chrome blog: "Chrome 157 marks the official stable release of the HTML-in-Canvas API" (published 2026-10-26) [V] https://developer.chrome.com/blog/html-in-canvas ; Edge 157 web platform notes list "HTML-in-canvas" [V] https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/157 ; MDN BCD 8.1.13 `CanvasRenderingContext2D.drawElementImage`: Chrome/Edge/WebView 157, marked experimental, non-standard-track [V] https://github.com/mdn/browser-compat-data/blob/main/api/CanvasRenderingContext2D.json ; Chromium `main` marks `CanvasDrawElement` `status: "stable"` [V] https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/platform/runtime_enabled_features.json5 . The chromestatus record (updated 2026-10-30) still reads "In development" while listing desktop/Android/WebView 157, so that status text is stale [V] https://chromestatus.com/api/v0/features/5172548013916160 . Origin trial: stage 148 to 150, extended to 154 (June 2026), then to 160 (Sept 2026) per the same record's extension stages and [V] https://developer.chrome.com/blog/html-in-canvas-ot-changes ("extended through Chrome 160"); so the earlier "OT 148 to 160" was right and the "correction" to 150 was wrong. Still untested: real behaviour in Chrome 159 (P4/P7) | WebKit position "Support"; "WebKit has begun early implementation work" in WebKit PR 70542 [V] (same chromestatus record). Not shipped as far as found [U] | Mozilla position "No signal" [V] (same record) | No | n/a | WICG explainer is a living document, no status line ([V] https://github.com/WICG/html-in-canvas). Earlier "TAG review pending" is unsourced: [U]. Do not depend on it. |
| H | CSS Houdini Paint API | Cannot read the backdrop. Only paints its own box. [U: from spec design, not re-read] | Low [U] | Yes [U: not re-checked] | No [U] | No [U] | No [U] | n/a | Useful only for procedural rim/noise, not for glass. Not recommended. Row not re-verified in this pass (low value) |
| I | `-apple-visual-effect: -apple-system-glass-material` (private, WebKit) | It *is* the OS material | Native | No | iOS 26 only for the glass value; standard-blur values (`-apple-system-blur-material-thin` etc.) work on all versions; **does not work on the open web**; in WKWebView needs the private `WKPreferences` setting `useSystemAppearance`; App Store rejection risk [S] [alastair.is](https://alastair.is/apple-has-a-private-css-property-to-add-liquid-glass-effects-to-web-content/) (author confirmed it only by hacking the pref). CORRECTED: earlier "reported iOS 26 Safari" was wrong, the source says Safari does not expose it. dev.to six ways claims "iOS 26 Safari exposes it" [S], conflicting; unresolved, [U]. "Incompatible with `backdrop-filter` on same element" appears in neither fetched source: [U]. MacG page returned HTTP 403, not read | No | No | Unknown [U] | Undocumented; "not in Safari 26 release notes" not re-checked [U]. Treat as curiosity, not a tier. |

### 2.2 The SVG-in-backdrop-filter claim, verified

Claim: `backdrop-filter: url(#svg)` with `feDisplacementMap` works only in Chromium.

| Engine | Finding | Source | Verdict |
|---|---|---|---|
| Chromium | Works. Filter must exist in DOM before CSS references it or the surface flashes transparent: confirmed in the ladder article ("race... references the filter before the SVG node is hydrated... flashes transparent on load"). CORRECTED: the claim "needs overscan (`inset: -20px`) or edge gutters appear" was not found in the ladder, six-ways or kube.io text (searched for inset/overscan/-20px/gutter): [U], prototype P2 | [dev.to ladder](https://dev.to/dimonb19a/liquid-glass-needs-a-ladder-394j), [dev.to six ways](https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07), [kube.io](https://kube.io/blog/liquid-glass-css-svg) | Works [S]; flash [S]; overscan [U] |
| Safari/WebKit | [WebKit bug 245510](https://bugs.webkit.org/show_bug.cgi?id=245510): "backdrop-filter: url(#some-svg-filter) doesn't work with SVG filters like feDisplacementMap" (CORRECTED title; the earlier quote was paraphrased). Status NEW, created 2022-09-22, last change 2026-09-06 02:16 UTC (earlier doc said 09-05, local-time offset). External contributor posted WebKit PRs 68614 (implementation), 68613 (GPU-process crash fix, independent) and 69566 between 2026-07-16 and 2026-09-06; the contributor states EWS was green on 68614. A June 2026 comment re-tested Safari, Firefox, Chrome. **No merge is recorded in the bug.** Checked via REST API https://bugs.webkit.org/rest/bug/245510/comment | WebKit Bugzilla [V] (REST) | Not supported as of the last bug update (2026-09-06). Latest Safari in web-features is 27.2 (2026-10-26); whether Safari 27.x contains a fix is not shown by the bug, so a quick test in Safari 27.2 is still needed: [U] |
| Firefox | Bugzilla [1972363](https://bugzilla.mozilla.org/show_bug.cgi?id=1972363) (feImage + feDisplacementMap on backdrop-filter does nothing, Firefox 138) was closed as DUPLICATE of [1961378](https://bugzilla.mozilla.org/show_bug.cgi?id=1961378) "backdrop-filter gets ignored if it would fall back to a blob image (such like with some SVG url filters)", status NEW (last change 2025-10-19). A Mozilla dev says backdrop-filter "doesn't support drawing non-GPU-accelerated filters"; enabling `gfx.webrender.svg-filter-effects.fedisplacementmap` / `feimage` prefs crashed for them. Same thread: "Safari matches us". | Bugzilla REST [V]; [dev.to ladder](https://dev.to/dimonb19a/liquid-glass-needs-a-ladder-394j) [S] for "renders nothing, panel becomes a transparent hole"; [Mozilla Connect idea](https://connect.mozilla.org/t5/ideas/support-svg-filters-in-backdrop-filter-for-advanced-glass/idc-p/98505) not read (HTTP 403) | Not supported [V]. "Whole surface goes transparent" is [S]; Bugzilla title says the *whole backdrop-filter is ignored*, which would leave the tint background and lose the blur: needs a test, [U] |
| MDN | Syntax block lists `backdrop-filter: url("filters.svg#filter") blur(4px) saturate(150%)` and `url("common-filters.svg#filter")`; BCD has no sub-feature for url() support | [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter) + [BCD](https://github.com/mdn/browser-compat-data/blob/main/css/properties/backdrop-filter.json) [V] | Spec allows it (see next row); MDN does not show per-engine status |
| Spec | Filter Effects 2 says "The first filter function or filter reference in the `<filter-value-list>` takes the element's Backdrop Root Image as the input image", i.e. url() references are specified | [V] https://drafts.csswg.org/filter-effects-2/ (draft; "does not yet have Working Group consensus") | url() in backdrop-filter is in the draft. kube.io's remark "isn't part of the CSS spec" is outdated or loose |
| caniuse | Does not report url() separately (data has only 3 notes: flag, prefix, Firefox pref) | [V] https://github.com/Fyrd/caniuse/blob/main/features-json/css-backdrop-filter.json | Inconclusive |
| Chromium | Works. Confirmed by the WebKit bug reporter's Chrome screenshot, kube.io (Chrome-only demo) and liqvued (Chromium-only) | [S] | Works, no Chrome-team source found |

Consequences:
- `@supports (backdrop-filter: url(#x))` **lies** in Firefox (passes, then does nothing). The "passes `@supports`" half is [S] dev.to ladder only; not tested here: [U]. Gate on engine (UA-CH or `CSS.supports` plus Chromium check), as [liqvued](https://ivoyt.github.io/liqvued/guide/browser-compatibility) does: its page says detection uses `CSS.supports('backdrop-filter', 'url(#x)')` plus a Chrome user-agent check [V].
- One article claims "works everywhere" for plain turbulence displacement on elements (item 4 in dev.to six ways). That is `filter:` on a normal element, not `backdrop-filter:`; do not confuse the two. [V] The article text (item 4) says this; item 5 says "only Chromium supports SVG filters in backdrop-filter. Safari and Firefox render nothing at all".

### 2.3 Desktop webview notes

| Webview | Engine | Notes |
|---|---|---|
| Electron | Chromium | Full tier D works in principle. Electron stable 45.7.0 (2026-12-09) ships Chromium 156 [V] https://electronjs.org/headers/index.json; backdrop-filter url() is Chromium behaviour [S] (see 2.2). kube.io: "viable inside Chromium-based runtimes like Electron" [V] https://kube.io/blog/liquid-glass-css-svg. The app pins the Chromium version, so predictable [V]. Not tested inside Electron: [U] (P2). Electron `nativeTheme` docs list `shouldUseDarkColors`/`shouldUseHighContrastColors`/inverted scheme; no reduced-transparency property found there [V] https://github.com/electron/electron/blob/main/docs/api/native-theme.md. Whether Chromium inside Electron resolves `prefers-reduced-transparency` from the OS on each platform: [U]. |
| WebView2 | Chromium (Edge) | Same engine as Edge. Two distribution modes: Evergreen (auto-updating) and Fixed Version (app ships a specific runtime, over 250 MB, not auto-updated) [V] https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution. CORRECTED: earlier said just "Evergreen". Exact parity per version not checked: [U]. |
| WKWebView (macOS/iOS) | WebKit | Tier A + B + C only. No D (bug 245510). `prefers-reduced-transparency` not supported (bug 175497) and `forced-colors` never active; use `prefers-contrast` [V]. Native `NSGlassEffectView` is the real thing but is outside the web [U: not looked up; do not cite]. |
| Tauri on Linux (WebKitGTK) | WebKit GTK port | Backdrop-filter support added in WebKitGTK 2.30.0 (2020-09) and bug 169988 is FIXED [V] https://webkitgtk.org/2020/09/11/webkitgtk2.30.0-released.html . Known open GTK-only bug: with a sibling, the backdrop wrongly includes the older sibling ([WebKit 275819](https://bugs.webkit.org/show_bug.cgi?id=275819), NEW, 2024) [V]. CORRECTED: earlier text cited 275819 for "slow CPU blur"; it is not about speed. Likewise [RH bug 2395768](https://bugzilla.redhat.com/show_bug.cgi?id=2395768) is a Fedora **Firefox** report ("backdrop-filter: blur is laggy when GPU acceleration isn't available", CLOSED EOL), not WebKitGTK [V]; the slow-without-GPU point is [S] for WebKitGTK at most. NVIDIA: [WebKit 303811](https://bugs.webkit.org/show_bug.cgi?id=303811) is "Blank WebView on NVIDIA RTX 50 series"; a WebKitGTK maintainer comments that "blur (and other 3D transforms) is not expected to work with dmabuf renderer disabled" [S]. The [Tauri docs page](https://v2.tauri.app/develop/debug/linux-graphics/) lists `WEBKIT_DISABLE_DMABUF_RENDERER=1` as a workaround but does not mention backdrop-filter [V]. A newer GTK/WPE bug "backdrop-filter misses the backdrop-filter of earlier elements" ([325626](https://bugs.webkit.org/show_bug.cgi?id=325626)) was FIXED 2026-10-15 [V]. "Backdrop-filter with CSS variables ignored on webkitgtk 4.1 2.46.6" was not re-sourced: [U]. Current WebKitGTK stable is 2.54.4 (2026-12-02); 2.52 was the stable series from 2026-03-18 to 2026-09-16, and 2.55.1 (2026-12-02) is a development release [V] https://webkitgtk.org/news.html (CORRECTED 2026-12-13; earlier text said 2.52). Must have an opaque fallback (still the right call). |

### 2.4 Pitfalls checklist

| Pitfall | Detail | Source |
|---|---|---|
| Backdrop root | Triggers on an element: `filter` (not none), `opacity<1`, `mask`/`mask-image`/`mask-border`/`clip-path` (not none), `backdrop-filter` (not none), `mix-blend-mode` (not normal), `will-change` of those, plus `<html>`. A descendant's backdrop-filter then only sees content painted between that ancestor and itself. Looks like "no effect". The spec marks the Backdrop Root definition as lacking Working Group consensus (CSSWG issue 53), so engines may differ in edge cases. | [V] [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter), [spec §3](https://drafts.csswg.org/filter-effects-2/#BackdropRoot) |
| Nested glass | CORRECTED. Earlier text: "a glass element inside a glass element only blurs its parent's already-filtered result". Per spec, `backdrop-filter` is itself a backdrop-root trigger, so an inner glass element's backdrop is only what is painted between the outer glass element and the inner one (outer's own background, siblings), **not** the outer's filtered backdrop. Result: inner glass blurs almost nothing. Still consistent with Apple's "avoid layering Liquid Glass elements on top of each other" ([V] Adopting; WWDC 219 "always avoid glass on glass"). Flatten: one blur layer, children transparent. Not prototyped: [U] for exact engine behaviour. | [V] spec §3 and MDN (trigger list); [U] observed behaviour |
| Containing block | A computed `backdrop-filter` other than none creates a stacking context **and** a containing block for absolute and fixed descendants (same as `filter`), except on the root element. | [V] https://drafts.csswg.org/filter-effects-2/ ("A computed value of other than none results in the creation of both a stacking context and a Containing Block for absolute and fixed position descendants") |
| Overflow clipping | Ancestor `overflow: hidden` clips what the backdrop can read. | [S] dev.to; not found in the spec text. [U] |
| Stacking context | Glass must be above the content it samples, in a shared stacking context. Shadow roots do not isolate stacking by themselves. | [U] (own reasoning; no source). `backdrop-filter` itself creates a stacking context [V] spec |
| Radius clipping | Backdrop is clipped by the element's border box including `border-radius`; the backdrop-filter output is clipped to that box ("Note that the children of B are not considered for the sizing or location of this clip"). Mask edges are not anti-aliased the same in all engines. | clip: [V] spec §2.1; AA claim: [U] |
| Edge pixels of blur | Spec: blur in backdrop-filter uses `edgeMode="mirror"` at the element border box edge, so no dark/transparent fringe from outside pixels. | [V] spec §2.1. Whether displacement near the box edge needs extra "overscan" is [U] (no source found, see 2.2). |
| Legibility | Glass is a variable background. Test on brightest content. Add tint/dim, use vibrancy-like text (shadow, `mix-blend-mode` is risky because it makes a backdrop root). | HIG [V]; shadow/blend advice [S] dev.to; `mix-blend-mode` trigger [V] MDN |
| Filter region | Default filter region clips displaced pixels. Enlarge the region. | [S] dev.to six ways ("x=-10%... width=120%") |
| Filter IDs | Collide across instances. Generate unique IDs. | [S] dev.to (not independently confirmed; follows from HTML id uniqueness) |
| Shadow DOM and `url(#id)` | **Not settled by sources.** No spec text found that defines scoping of `url(#id)` in `filter` / `backdrop-filter` across shadow boundaries (Filter Effects 1/2 say nothing explicit). Evidence found: (a) 2016 W3C mailing-list comments (Anne van Kesteren: `filter: url(#id)` should not cross the shadow boundary; Amelia Bellamy-Royds: inline-SVG references should behave like other ID references) [S]; (b) WebKit bug 212820 "SVG fragment reference fails in shadow tree under some circumstances", `filter:url(#myFilter)` failed with multiple shadow trees containing the SVG; status RESOLVED FIXED 2023-06-27 (commit 265565@main), so the earlier doc's use of it as an open problem is outdated [V] https://bugs.webkit.org/rest/bug/212820 ; (c) WebKit 174977 (`<use href>` in shadow tree) also FIXED 2019 [V]. Reasonable working assumption: id lookup is scoped to the tree containing the referencing element, so a filter in document scope is **not** visible from CSS inside a shadow root, and `url(#lens)` inside a shadow stylesheet must point at an `<svg>` in the same shadow root. That is inference. **Needs a prototype (P3) in Chrome (only engine where T2 runs).** | [S]/[V] as marked, overall [U] |
| Displacement map limits | 8-bit channels cap displacement at -128..127 px per axis (kube.io's statement; true at `scale=256`, in general the cap is `scale/2` per the W3C formula in T2 note 4); 128 is neutral. Dynamic size change means re-rendering the map (kube.io: "nearly every tweak (besides animating filter props like scale) forces a full distortion map regeneration"). | [V] (read directly) https://kube.io/blog/liquid-glass-css-svg, but the author is not a spec; treat as [S] |
| Blur mismatch across tiers | If upgrading tiers changes blur, surface visibly thins. Keep blur constant; vary only displacement. | [S] dev.to ladder |
| Large surfaces | Lensing over big panels kinks high-contrast straight lines at corners. Use on small chrome only. | [S] dev.to ladder |

## 3. Existing open-source attempts

| Project | What | License | Convincing? | Notes |
|---|---|---|---|---|
All rows re-opened 2026-12-13 via GitHub / npm APIs and the pages themselves. "Convincing?" is the earlier author's visual judgement and was **not** re-evaluated: [U].

| Project | What / technique | License | Convincing? | Notes |
|---|---|---|---|---|
| [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react) | React component; displacement + chromatic aberration + elasticity; modes `standard`/`polar`/`prominent`/`shader` | MIT [V] (GitHub API) | README warns "Safari and Firefox only partially support the effect (displacement will not be visible)" [V]. 6,937 stars; last push 2025-06-13, i.e. dormant for 18 months [V] | React-only; port of the ideas, not code, to Web Components. Does not state which of A-E it uses beyond "displacement"; code not read: [U] |
| [PallavAg/liquid-glass-web-react](https://github.com/PallavAg/liquid-glass-web-react) | **New, not in the earlier doc.** Generates a displacement map and applies SVG `feDisplacementMap` to the *content itself* (`filter`, not `backdrop-filter`), claims Chrome, Safari and Firefox, no fallbacks; ~5 kB, zero deps; inspired by [Aave's write-up](https://aave.com/design/building-glass-for-the-web) | MIT [V]; 100 stars; npm 0.1.1 (2026-06-10) [V] | Cross-browser claim is the README's own: [S]. This is technique E (without foreignObject) and contradicts the old take-away below until tested in P2 | Lens refracts live DOM that is *inside* the lens component, so it is not a backdrop effect over arbitrary page content: [U] |
| [kube.io article](https://kube.io/blog/liquid-glass-css-svg) | Snell's-law derived displacement map, surface profiles (convex circle, convex squircle, concave, lip), specular via a second `feImage` combined with `feBlend` | No licence text on the page (searched for "licen"); no repo found [V] | Calls itself a proof of concept ("not... real components for production"); demo is Chrome-only; says Electron is viable [V] | Math is reusable as an idea. Ask the author before copying code. |
| [liqvued](https://github.com/IVoyt/liqvued) | Vue 3 component; displacement maps via Canvas, `backdrop-filter: url(#f)`; auto-fallback to `blur(12px)` in Safari/Firefox via `CSS.supports()` + UA check | MIT, "Copyright 2026 Igor Voytovich" [V]; 1 star, pushed 2026-07-26 | Not evaluated visually | Good model for the gating logic. Very small project, treat as an example not a dependency |
| [open-glass-ui](https://github.com/moekoelueker/open-glass-ui) | **New.** 40 accessible components, "CSS-first" glass; `renderer="auto"` resolves to plain CSS, SVG refraction and WebGL are opt-in; claims tests across Chromium, Firefox, WebKit | MIT [V]; 45 stars, push 2026-11-09, npm 0.5.1 | Not evaluated | Closest design to our tiers T1/T2/T3; worth reading its RENDERERS doc |
| [dev.to: Liquid Glass needs a ladder](https://dev.to/dimonb19a/liquid-glass-needs-a-ladder-394j) | Tiered fallback design (gates compose) | Article; no licence stated [S] | Design pattern is what we want | Closest to our strategy |
| [dev.to: 6 ways](https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07) | Survey incl. WebGL and `-apple-visual-effect` | Article; no licence | Survey only | Contains two wrong or conflicting claims: Safari "still wants `-webkit-`" (wrong for 18+, see section 2) and "iOS 26 Safari exposes `-apple-visual-effect`" (conflicts with alastair.is) |
| [LogRocket](https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/), [ekino Medium](https://medium.com/ekino-france/liquid-glass-in-css-and-svg-839985fcb88d) | Tutorials for the SVG displacement approach | Articles | LogRocket URL returns HTTP 200 but was not read; ekino returns HTTP 403 | Existence only: [U] for content |
| `@liquidglass/react` (borabiricik/liquid-glass) | React effect | npm: MIT; GitHub API: no licence detected; 18 stars; last push 2025-06-18 | Not evaluated | Licence metadata conflicts: [U] |
| `@developer-hub/liquid-glass` | npm description is "Missing React, typescript NPM library creation template", no licence, no repository field; a different README says "Liquid Glass Card Component" | None declared | Not evaluated | Unclear provenance: do not use |
| CodePens ([Sachin-Kizhakkepurath](https://codepen.io/Sachin-Kizhakkepurath/pen/VYPpWvB), [erikputz](https://codepen.io/erikputz/pen/dPNvPpy)) | SVG displacement demos | HTTP 403 for automated fetch; licence not checked. "CodePen default is MIT" was recalled from memory: [U] | Not evaluated | Do not rely on licence |

Take-away (CORRECTED): the earlier line "nobody has a convincing cross-browser Liquid Glass" is not established. Most projects ship displacement as Chromium-only plus blur fallback ([V] for rdev, liqvued, kube.io). But liquid-glass-web-react [S] claims a cross-browser variant (filter on content, technique E) and open-glass-ui [S] offers SVG/WebGL opt-ins tested in three engines. Neither was tested here; P2 should include them.

## 4. Recommended layered strategy

Status of this whole section: it is a **proposal**, not a fact. Tier behaviour is [U] until prototypes P1 to P6 run. Individual facts it leans on carry their own labels in sections 1 to 3.

Principle: **one component API, three render tiers**, picked at runtime; blur radius identical across tiers so upgrade never visibly thins the surface ([S] ladder article gives the reason, see 2.4).

| Tier | Where | Look | Mechanism |
|---|---|---|---|
| T0 Floor | `prefers-contrast: more`, `prefers-reduced-transparency: reduce`, no `backdrop-filter`, WebKitGTK without GPU | Opaque system-coloured surface, 1px border | Solid `background` |
| T1 Baseline | Everything with `backdrop-filter` | Frosted material: blur + saturate + tint + rim light + soft shadow | A + B + C |
| T2 Enhanced | Chromium (incl. Electron, WebView2), fine pointer, motion allowed, small surface | T1 plus edge lensing and specular via SVG displacement | D |
| T3 Experimental (optional) | Opt-in, hero elements only | Shader refraction | F (+G if it ships) |

Detection order: reduced-transparency/contrast first; then `CSS.supports('backdrop-filter','blur(1px)')`; then Chromium check plus `CSS.supports('backdrop-filter','url(#x)')` for T2. Do not rely on `@supports` alone (Firefox reportedly passes it and renders nothing: [S] ladder article, [U] untested).

Apple's own behaviour for the settings (WWDC 219 [V], see section 1): Reduce Transparency = frostier, not opaque; Increase Contrast = black/white with a contrasting border; Reduce Motion = weaker effects, no elastic. Whether T0 should be fully opaque or "frostier" is open question 13.

### T0 floor

Syntax review (reading only, nothing was rendered): both rules are syntactically valid CSS. Notes: (1) a media list with an unsupported feature (`prefers-reduced-transparency` in Firefox/Safari) evaluates that item false and does not break the other item [U, from the Media Queries rule that unknown features give "not all"; not tested]. (2) The T0 rule must come **after** the T1 `.glass` rules, or have higher specificity, otherwise T1 background/box-shadow win. (3) It does not reset `-webkit-backdrop-filter`, so Safari/iOS 9 to 17 would still blur: add `-webkit-backdrop-filter: none`. (4) `box-shadow` rim/glow from T1 also stays on; reset it for a true opaque floor.

```css
@media (prefers-contrast: more), (prefers-reduced-transparency: reduce) {
  .glass {
    background: Canvas;
    -webkit-backdrop-filter: none;
            backdrop-filter: none;
    box-shadow: none;
    border: 1px solid CanvasText;
  }
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: color-mix(in srgb, Canvas 92%, transparent); }
}
```

Note `prefers-reduced-transparency` is Chromium-only by default (see section 2, [V]), so also offer a JS/attribute override (`reduce-transparency` property). Host bridging: Electron `nativeTheme` has high-contrast but no reduced-transparency property in its docs [V]; Tauri/WKWebView not checked: [U]. Hosts are a project decision (open questions).

### T1 baseline (regular glass)

Syntax review (reading only, nothing rendered). Fixed vs the earlier draft: (1) `.glass` lacked `position: relative`, so `::after { position: absolute; inset: 0 }` would anchor to some ancestor; added. (2) The `::after` set only `-webkit-mask`; unprefixed `mask` added so non-WebKit-alias engines are not relying on the alias (`mask-composite` is unprefixed in Chrome 120+, Safari 15.4+, Firefox 53+ [V] BCD; the legacy `-webkit-mask-composite: xor` keyword is the old spelling of `exclude`). (3) A `content-box` mask layer plus a plain layer with `exclude` is the common border-ring trick; not rendered here: [U]. Trailing `/* ... */` comments inside `box-shadow` are valid CSS.

```css
.glass {
  position: relative;
  background: color-mix(in srgb, var(--glass-tint, white) 12%, transparent);
  -webkit-backdrop-filter: blur(var(--glass-blur, 20px)) saturate(180%);
          backdrop-filter: blur(var(--glass-blur, 20px)) saturate(180%);
  border-radius: var(--glass-radius, 999px);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / .55),          /* top rim */
    inset 0 -1px 0 rgb(255 255 255 / .12),
    inset 0 0 12px rgb(255 255 255 / .10),         /* inner glow */
    0 8px 24px rgb(0 0 0 / .18);                   /* lift */
}
/* gradient rim via mask (no extra element needed for the border) */
.glass::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
  background: linear-gradient(135deg, rgb(255 255 255 / .7), transparent 40%, rgb(255 255 255 / .25));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask-composite: exclude;
  pointer-events: none;
}
```

Keep the mask on the `::after` only. CORRECTED rationale: the earlier text said a mask on `.glass` itself "would make it a backdrop root and break its own blur". Per spec a backdrop root only bounds the backdrop of its *descendants*, and the element's own mask applies to its whole output including the blur (step 2.1; dev.to six ways even uses this to fade blur at the edges, [S]). So the rule stands for a different reason: a mask on `.glass` would also clip the rim `::after` and the outer `box-shadow`, and would make `.glass` a backdrop root for any nested glass. Behaviour per engine not tested: [U].

### T2 enhanced (Chromium only)

Syntax review (reading only; none of this was rendered, so all behaviour is [U] until P2/P3). The SVG and CSS parse. Problems found:
1. **Selector cannot work in a Web Component.** `html[data-glass~="lens"] .glass` inside a shadow root's stylesheet never matches, because shadow-tree rules cannot see ancestors outside the shadow root. Use a host attribute (`:host([glass~="lens"]) .glass`) or a custom property. (`:host-context()` is non-standard; not relying on it.)
2. **`url(#lens)` from a shadow stylesheet** points at an id that, by the working assumption in 2.4, must be in the same shadow root. The `<svg>` below would have to be placed inside the component's shadow root (P3 decides).
3. **`inset: -20px` on `.glass` itself enlarges the visible glass** (and its radius clip, rim and shadow) by 20px per side; the comment calls it an "overscan on the sampling layer" but there is no separate sampling layer. It also needs `.glass` to be positioned. Overscan is itself [U] (see 2.2). Either drop it or put the backdrop-filter on an inner absolutely positioned layer.
4. `<feImage href="data:...">`: SVG2 `href` is valid; `...` is a placeholder. With the default `filterUnits=objectBoundingBox`, `x="0" y="0" width="100%" height="100%"` is valid (percentages resolve against the bounding box). `scale="40"` gives at most +-20 px: the spec formula is `P'(x,y) = P(x + scale*(XC(x,y) - .5), y + scale*(YC(x,y) - .5))` [V] https://www.w3.org/TR/filter-effects-1/ (feDisplacementMap). So the real displacement ceiling is set by `scale`, not by kube.io's "-128 to 127 px" (that is the map's raw channel range, which applies when scale is 256). The same spec section carries the note "Implementations do not match specification" (CSSWG issue 113): per-engine differences in feDisplacementMap are expected, so P2 must compare engines pixel-wise.
5. Firefox bug 1972363 involved exactly `feImage` + `feDisplacementMap` on backdrop-filter (silent failure): [V], so T2 must never be offered there.

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage href="data:image/png;base64,..." result="map"/>      <!-- precomputed R/G displacement map, 128 = neutral -->
    <feDisplacementMap in="SourceGraphic" in2="map" scale="40"
                       xChannelSelector="R" yChannelSelector="G"/>
  </filter>
</svg>
```

```css
/* inside the component's shadow-root stylesheet; the <svg> above must live in the same shadow root (assumption, P3) */
:host([glass~="lens"]) .glass {
  backdrop-filter: url(#lens) blur(var(--glass-blur, 20px)) saturate(180%);
  /* removed: `inset: -20px` overscan. It resized the visible glass and is itself unverified, see note 3 above. */
}
```

(Snippet revised for note 1 and 3 above; still untested.)

Notes:
- Engine-gate with JS, set the `glass="lens"` attribute on the host, only after the `<svg>` is in the DOM (avoids the transparent flash, [S] ladder article).
- Map is generated per shape and size (Snell's-law profile, see kube.io); cache by `(width, height, radius)`.
- Optional specular: `feSpecularLighting` (or a second precomputed highlight map via `feBlend`) as the last primitive.
- Keep this tier off for large surfaces.

### Behaviours to implement at the component level

| Behaviour | Web approach | Tier |
|---|---|---|
Status: all rows are design proposals, [U] until P1 to P6. Facts inside them: Apple's target behaviour is in section 1 [V]; "cannot read backdrop pixels" is [U] (no source; true for cross-origin canvas reads, but the DOM backdrop is not readable at all without html-in-canvas); `light-dark()` selects a colour per colour-scheme, it does not sample content, so it cannot do per-region luminance (from the CSS definition, not re-read: [U]). The `[View Transitions]` link in the earlier text was a dangling reference, no URL.

| Behaviour | Web approach | Tier |
|---|---|---|
| Adaptive light/dark | Sample the backdrop luminance (down-scaled canvas) and set `--glass-tint`; or follow the page theme. Apple's small elements flip light/dark, large ones do not (section 1 [V]), so only small chrome needs flipping. | T1+ |
| Morphing | Animate `border-radius`, `width`, `height` with CSS transitions or View Transitions (MDN: https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API, not opened: [U]); avoid re-rendering displacement map per frame (reuse scale-only animation: kube.io says animating filter props like `scale` is cheap [V]) | T1+ |
| Grouping/merging | One shared glass layer in a container element; children transparent. Optional SVG "gooey" metaball filter on the *shape* (alpha blur + threshold), not on the backdrop. Mirrors SwiftUI `GlassEffectContainer` spacing rule (section 1 [V]). | T1 (merge shape) / T2 |
| Scroll edge effect | Sticky bar with stacked masked blur layers (progressive blur, 4 to 7 layers) or a gradient mask on a single layer; no hard divider. Scroll-driven animations can fade it in. "4 to 7 layers" has no source: [U]. Layer cost: [S] six-ways article. | T1 |
| Press interaction | `scale`, rim brightness, radial highlight following pointer via CSS custom properties. Apple: glow spreads from the touch point and onto nearby glass (WWDC 219 [V]). Reduce Motion disables elastic effects [V]. | T1+ |

## 5. Prototypes to build (each one standalone HTML page, no build step)

| # | Page | Compares | Pass criteria |
|---|---|---|---|
| P1 | `materials-ladder.html` | T0, T1 (ultra-thin, thin, regular, thick as 4 `--glass-blur`/tint presets), light/dark, over photo, text, and stripes | Side-by-side with a screenshot of native iOS/macOS materials; text contrast measured |
| P2 | `svg-displacement-backdrop.html` | Tier D in Chrome vs Safari vs Firefox, with and without engine gate, with and without overscan | Documents exactly what each engine does today (incl. Safari 27.2, Firefox 162, and whether Firefox keeps the tint when it ignores the filter); also tests in Electron and, if available, WebKitGTK and WKWebView; includes technique E (`filter` on live content, as in liquid-glass-web-react) and open-glass-ui's SVG renderer |
| P3 | `shadow-dom-filter-scope.html` | `url(#id)` resolution: filter in document scope vs in same shadow root vs two instances; plus `backdrop-filter` inside nested shadow roots and slotted content | Tells us where the `<svg>` must live inside a custom element |
| P4 | `webgl-refraction.html` | Shader over a snapshot texture (e.g. rendered backdrop image) with Snell's law, dispersion, specular; measure fps on low-end | Decides whether T3 is worth keeping; check feasibility of live backdrop via html-in-canvas: it shipped in Chrome/Edge 157 (see row G, 2.1); test `drawElementImage` behaviour (scroll lag, fps) in current Chrome stable (159) |
| P5 | `merge-morph-scroll-edge.html` | Group merge (metaball shape), button-to-popover morph, sticky bar with progressive blur | Perf at 60 fps on 1 mid-range laptop; no nested backdrop-filter |
| P6 | `a11y-fallbacks.html` | Toggle `prefers-reduced-transparency`, `prefers-contrast`, forced-colors, `prefers-reduced-motion`; manual override attribute | Every tier remains readable; contrast ratios logged. Note: `forced-colors` never matches in Safari (BCD, [V]); Increase Contrast on Apple hosts arrives via `prefers-contrast` only |

## Open questions (project owner decides)

1. Is T2 (Chromium-only SVG displacement lensing) in scope for v1, or ship T0 and T1 only and revisit after WebKit bug 245510 lands?
2. Is T3 (WebGL/WebGPU shader) wanted at all, as opt-in, or out of scope?
3. How faithful vs how cheap: acceptable GPU cost budget per screen (for example max N glass surfaces, max blur radius)?
4. Primary targets: which of Electron, Tauri (WebKitGTK), WKWebView, WebView2 must be first-class? Is Linux WebKitGTK degrade-to-opaque acceptable?
5. Engine detection by user-agent/UA-CH (reliable, impure) or feature probing by rendering test (pure, async, slower)?
6. Where may the SVG filter live: global singleton in the document (needs host cooperation), injected by the library into `document.body`, or per shadow root? Depends on prototype P3.
7. Reduce-transparency policy: honour the media query (Chromium only), add an explicit `reduce-transparency` attribute/property, or read the OS setting through the host app?
8. Adaptive light/dark glass: follow page theme only, or sample the backdrop (costly, limited by cross-origin)?
9. Clear vs regular variant: ship both in v1, or regular only?
10. Do we copy the displacement map math from kube.io and similar (check licence/permission), or derive our own from Snell's law?
11. Private `-apple-visual-effect` in WKWebView (needs private `useSystemAppearance`; see row I): ignore completely, or allow as an opt-in progressive enhancement for non-App-Store use?
12. Do we ship precomputed displacement maps (static, small set of radii) or generate them at runtime (canvas, cached)?

New questions from the 2026-12-13 verification (not decided here):

13. Reduce Transparency: Apple makes glass "frostier" (WWDC 219), not opaque. Should T0 follow Apple (heavier blur and tint, still translucent) or go opaque for simplicity and contrast guarantees? Same question for Increase Contrast (Apple: black/white with a contrasting border).
14. Where does the SVG `<filter>` live relative to the shadow root (open question 6) given the working assumption that id references are scoped per tree? Needs P3 in Chrome before the answer is known.
15. Technique E (`filter: url()` on live content, as liquid-glass-web-react claims for all three engines): is a lens that only refracts its own child content acceptable, or must glass refract arbitrary page content behind it?
16. Is Safari 27.x already past WebKit bug 245510? The bug is NEW as of 2026-09-06 with unmerged fix PRs; shipping status in Safari 27.2 must be tested, and the policy for T2 on Safari decided after.
17. html-in-canvas: shipped in Chrome/Edge 157 (Chrome blog, Edge notes; the chromestatus text "In development" is stale). Not in Safari or Firefox. Test behaviour in Chrome 159 before deciding whether T3 may rely on it.
18. Fixed-version WebView2 and pinned Electron mean Chromium versions differ per app: what minimum Chromium version do we declare for T1 (76) and T2 (any, but unknown)?
19. Licensing: kube.io has no stated licence. Besides asking permission, the spec formula for feDisplacementMap and Snell's law are public; do we derive our own map code (question 10 already covers this)?
20. Host bridging for Reduce Transparency: Electron `nativeTheme` has no such property in its docs; do we require hosts to pass an attribute?

## Verification log (2026-12-13)

Method: primary data fetched with curl into a scratch folder and searched (Apple JSON and transcripts, MDN BCD, web-features, caniuse, chromestatus, Bugzilla REST, GitHub/npm APIs, spec text). Result values: confirmed / corrected (X to Y) / could not verify.

| # | Claim checked | Result | Source |
|---|---|---|---|
| 1 | HIG: two families (Liquid Glass, standard); no glass in content layer; slider/toggle exception; sparingly | Confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/materials.json |
| 2 | HIG: regular vs clear; clear only over rich media; ~35% dark dim | Confirmed | same |
| 3 | HIG: iOS materials ultra-thin/thin/regular/thick; quaternary poor on thin/ultra-thin; macOS behind/within window | Confirmed | same |
| 4 | Adopting: morphing, scroll edge effect, avoid layering glass, combine for performance | Confirmed | https://developer.apple.com/tutorials/data/documentation/technologyoverviews/adopting-liquid-glass.json |
| 5 | Adopting doc is the source for "grouping/merging" and "tint" | Corrected: grouping and morph rules are in "Applying Liquid Glass to custom views"; tint/colour rules are in HIG Color | https://developer.apple.com/tutorials/data/documentation/swiftui/applying-liquid-glass-to-custom-views.json , https://developer.apple.com/tutorials/data/design/human-interface-guidelines/color.json |
| 6 | Liquid Glass overview page "not retrievable" | Corrected to retrievable (short) | https://developer.apple.com/tutorials/data/documentation/technologyoverviews/liquid-glass.json |
| 7 | WWDC25 219 and 356 session numbers/titles; transcripts "not fetched" | Corrected: titles confirmed, transcripts load from the Apple page | https://developer.apple.com/videos/play/wwdc2025/219/ , https://developer.apple.com/videos/play/wwdc2025/356/ |
| 8 | Lensing, highlights, adaptive tint, small-flip/large-no-flip, shadows, illumination, concentricity, glass-on-glass | Confirmed (transcript wording differs: "highlights", not "specular") | WWDC 219 transcript |
| 9 | "Bouncy scale" on press; "scroll edge replaces hard separators" | Could not verify (Apple says "elastic"; Reduce Motion disables it) | WWDC 219, Adopting doc |
| 10 | Reduce Transparency / Increase Contrast / Reduce Motion effects | New fact added (not in old doc) | WWDC 219 transcript |
| 11 | WWDC 356 shape types fixed/capsule/concentric | New fact added | WWDC 356 transcript |
| 12 | backdrop-filter Baseline 2024 "newly available" | Confirmed (low since 2024-09-16) | https://unpkg.com/web-features/data.json |
| 13 | About 97% global support | Confirmed (97.21%) | https://github.com/Fyrd/caniuse/blob/main/features-json/css-backdrop-filter.json |
| 14 | Firefox 103 | Confirmed (plus pre-123 unknown-GPU caveat) | https://github.com/mdn/browser-compat-data/blob/main/css/properties/backdrop-filter.json |
| 15 | Safari still needs `-webkit-` | Corrected: unprefixed from Safari 18; prefix only for 9 to 17 | same BCD + web-features |
| 16 | prefers-reduced-transparency Chromium only | Confirmed with detail: Chrome/Edge 118, Firefox 113 behind pref, Safari no (WebKit 175497 NEW) | https://github.com/mdn/browser-compat-data/blob/main/css/at-rules/media.json , https://bugs.webkit.org/show_bug.cgi?id=175497 |
| 17 | prefers-contrast support | New fact (Chrome 96, Firefox 101, Safari 14.1) | same BCD |
| 18 | forced-colors on Safari | New fact: never active on Apple platforms | same BCD |
| 19 | WebKit bug 245510 title, status NEW, date, PRs 68614/68613/69566 | Corrected: title wording; last change 2026-09-06 (not 09-05); no merge recorded | https://bugs.webkit.org/rest/bug/245510/comment |
| 20 | url() in backdrop-filter works only in Chromium | Confirmed for Safari and Firefox (bug trackers); Chromium works per [S] sources only | https://bugs.webkit.org/show_bug.cgi?id=245510 , https://bugzilla.mozilla.org/show_bug.cgi?id=1972363 |
| 21 | Firefox: "renders nothing, surface goes fully transparent" | Corrected: Bugzilla says the filter does nothing / backdrop-filter is ignored (bug 1961378, NEW); "fully transparent" is blog-only | https://bugzilla.mozilla.org/rest/bug?id=1961378 |
| 22 | `@supports` passes in Firefox | Could not verify (blog claim only) | https://dev.to/dimonb19a/liquid-glass-needs-a-ladder-394j |
| 23 | url() in backdrop-filter is in the spec | New fact: yes, "filter reference" in Filter Effects 2 | https://drafts.csswg.org/filter-effects-2/ |
| 24 | WebKit 313914 (foreignObject filter) | Confirmed NEW; scope is "Safari only" (Firefox reportedly works) | https://bugs.webkit.org/rest/bug/313914/comment |
| 25 | Chromium needs overscan `inset:-20px` | Could not verify (not in any cited article) | searched ladder, six-ways, kube.io |
| 26 | Backdrop root triggers | Confirmed | https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter , spec §3 |
| 27 | Nested glass blurs parent's already-filtered result | Corrected: backdrop-filter is itself a backdrop-root trigger, so the child sees only content inside the parent | spec §3 |
| 28 | "Mask on `.glass` itself makes it a backdrop root and breaks its own blur" | Corrected: root bounds descendants; own mask masks own output incl. blur | spec §2.1 / §3, dev.to six ways |
| 29 | backdrop-filter creates containing block for fixed descendants | Confirmed (blog claim promoted to spec) | https://drafts.csswg.org/filter-effects-2/ |
| 30 | Shadow DOM `url(#id)` scoping; WebKit 212820 | Corrected: 212820 is RESOLVED FIXED 2023-06-27; scoping rule not settled by sources, needs prototype | https://bugs.webkit.org/rest/bug/212820 |
| 31 | html-in-canvas: origin trial Chrome 148 to 160; supported from 157 | Confirmed (re-checked 2026-12-13; an earlier "correction" to OT 150 and "not confirmed shipped" was wrong): OT 148 to 150, extended to 154 then 160; stable in Chrome/Edge 157; chromestatus status text is stale | https://chromestatus.com/api/v0/features/5172548013916160 , https://developer.chrome.com/blog/html-in-canvas , https://developer.chrome.com/blog/html-in-canvas-ot-changes , https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/157 |
| 32 | html-in-canvas: TAG review pending | Could not verify | WICG README has no status text |
| 33 | WebKit position on html-in-canvas | New fact: "Support"; early implementation PR 70542 | chromestatus record |
| 34 | `-apple-visual-effect` (iOS 26 Safari, private setting) | Corrected: not available on the open web; WKWebView needs private `useSystemAppearance`; "incompatible with backdrop-filter" unverified | https://alastair.is/apple-has-a-private-css-property-to-add-liquid-glass-effects-to-web-content/ |
| 35 | WebKitGTK: backdrop-filter was missing, then fixed | Confirmed: added in 2.30.0, bug 169988 FIXED | https://webkitgtk.org/2020/09/11/webkitgtk2.30.0-released.html |
| 36 | WebKit 275819 = slow CPU blur | Corrected: it is a sibling-backdrop correctness bug, GTK-only | https://bugs.webkit.org/rest/bug/275819 |
| 37 | RH bug 2395768 = WebKitGTK slow blur | Corrected: it is Fedora Firefox, CLOSED EOL | https://bugzilla.redhat.com/rest/bug/2395768 |
| 38 | `WEBKIT_DISABLE_DMABUF_RENDERER=1` disables backdrop blur | Secondary only: WebKitGTK maintainer comment in 303811; Tauri docs list the workaround but not the blur effect | https://bugs.webkit.org/rest/bug/303811/comment , https://v2.tauri.app/develop/debug/linux-graphics/ |
| 39 | CSS variables in backdrop-filter ignored on webkitgtk 2.46.6 | Could not verify | none found |
| 40 | Electron = Chromium; WebView2 = Chromium, "evergreen" | Confirmed with correction: WebView2 also has Fixed Version mode; Electron 45.7.0 = Chromium 156 | https://electronjs.org/headers/index.json , https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution |
| 41 | rdev/liquid-glass-react: MIT, 6.9k stars, Safari/Firefox partial | Confirmed (6,937 stars; last push 2025-06-13) | https://api.github.com/repos/rdev/liquid-glass-react , its README |
| 42 | liqvued: MIT, engine detection + blur fallback | Confirmed | https://github.com/IVoyt/liqvued , https://ivoyt.github.io/liqvued/guide/browser-compatibility |
| 43 | kube.io: Snell's-law, profiles, proof of concept, Chrome-only demo, no licence stated, Electron viable | Confirmed | https://kube.io/blog/liquid-glass-css-svg |
| 44 | "Nobody has a convincing cross-browser Liquid Glass" | Could not verify; contradicted by project claims (liquid-glass-web-react, open-glass-ui), untested | https://github.com/PallavAg/liquid-glass-web-react |
| 45 | Other npm packages "MIT in search snippets" | Corrected: liquid-glass-web-react MIT, open-glass-ui MIT, @liquidglass/react MIT on npm only, @developer-hub/liquid-glass no licence and unrelated description | https://registry.npmjs.org/ (each package) |
| 46 | CodePens MIT by default | Could not verify (HTTP 403, from memory) | https://codepen.io/ |
| 47 | LogRocket / ekino articles exist | LogRocket HTTP 200, ekino HTTP 403; contents not read | URLs in section 3 |
| 48 | 8-bit map caps displacement at +-128 px | Corrected: real cap is scale/2 (W3C formula) | https://www.w3.org/TR/filter-effects-1/ |
| 49 | 20-layer mid-range Android cost attributed to ladder; 30 fps cap | Corrected attribution: 20 layers is in six-ways; 30 fps is in ladder | both dev.to articles |
| 50 | T0 CSS snippet | Syntax valid; corrected for order, `-webkit-backdrop-filter`, `box-shadow` | read-through |
| 51 | T1 CSS snippet | Corrected: missing `position: relative`, unprefixed `mask` added | read-through |
| 52 | T2 SVG/CSS snippet | Corrected: `html[data-glass]` selector cannot match from a shadow root; `inset: -20px` resizes the glass | read-through |

Tally of the 52 rows (updated 2026-12-13: row 31 moved from corrected to confirmed): confirmed 19 (rows 1-4, 8, 12-14, 16, 20, 24, 26, 29, 31, 35, 40-43), corrected 18 (5-7, 15, 19, 21, 27, 28, 30, 34, 36, 37, 45, 48-52), could not verify 7 (9, 22, 25, 32, 39, 44, 46), new facts added 6 (10, 11, 17, 18, 23, 33), partial 2 (38 secondary only, 47 existence only). "Confirmed" means the source matches the claim; "Corrected" rows were edited in place above.

Still needs a prototype or a real device (cannot be settled from sources): (a) shadow-root `url(#id)` resolution for `backdrop-filter` (P3); (b) whether Safari 27.2 or Firefox 162 now render `backdrop-filter: url()`; (c) whether displacement needs overscan; (d) real Chrome 159 html-in-canvas behaviour (availability itself is settled: shipped in 157); (e) nested-glass behaviour per engine; (f) Apple spring and timing curves; (g) WebKitGTK GPU and no-GPU behaviour; (h) Chromium in Electron/WebView2 resolving `prefers-reduced-transparency` from the OS.
