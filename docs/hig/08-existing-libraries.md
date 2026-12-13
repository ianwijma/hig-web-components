# 08 - Existing libraries: adopt, build on, or build new?

Date of research: 2026-12-13. Every fact is marked **verified (URL)** or **unverified**. Stars, downloads and dates were read from the GitHub and npm APIs on that date. Independently fact-checked on 2026-12-13: see section 7 "Verification log (2026-12-13)". Where the log corrects a statement, the log wins.

## 0. Verdict (short)

- **No library covers the target (still true after the re-check).** The target is: true custom elements, a broad HIG component set, real Liquid Glass (refraction), springs, interruptible gestures, macOS components, and React/Vue wrappers. Re-tested 2026-12-13: no library has broad HIG coverage AND true Liquid Glass AND spring/gesture animation AND custom elements (details in section 7.4).
- **Correction to the first draft:** it said "every library with a good glass look is React-only" and that GlassKit Elements is the "only other custom-element glass kit". Both are **false**. At least four newer kits ship real custom elements with refraction: **glassy-liquid** (19 components, WC + React + Vue + Svelte, analytic springs), **amazing-glass** (10 controls, WC + React + Vue), **gentpan/liquidglass** (`lg-*` elements), **hwyuanzi/LiquidGlass-UI** (Shadow DOM). They are small (controls and sheets only), 2 to 5 months old, one maintainer each. See section 1.3.
- **Closest by area:**
  - Broad set with real custom elements: **Ionic** (plus its community iOS 27 theme), but flat glass.
  - Broadest iOS 27 coverage with real glass and UIKit-derived springs/gestures: **liquid-gpu** (about 70 React components, 3 weeks old). React-only, **no licence**, not on npm.
  - Best custom-element glass + spring core: **glassy-liquid**. Small set (19), no navigation stack, lists, forms, or desktop controls.
  - Other glass/spring engines: **Glass-HQ liquid-glass** (small set) and **Glisse** (React-only).
- **Apple publishes nothing for the web**: verified (https://developer.apple.com/design/resources/): Figma/Sketch UI kits, fonts, SF Symbols and Icon Composer only. The page offers no web, HTML, CSS or web component resource (the first draft put this in quotation marks; that was a paraphrase, not a quote).
- **Recommendation: option (c), build new, borrowing pieces.** Option (b) on Ionic is the runner-up. Details in section 4. The owner decides. The fact-check changes the "borrow/build on" list: glassy-liquid is the nearest existing base for a framework-neutral glass and spring core (section 7.4).

## 1. Candidates

### 1.1 Comparison table

Legend: Glass = none / flat (backdrop-blur only) / refraction. Shadow = Shadow DOM. CE = true custom elements.

| Library | Licence | Last release / push | Stars / npm weekly dl | Tech | Components vs HIG | Glass | Springs / gestures | Shadow | macOS desktop | Desktop webview |
|---|---|---|---|---|---|---|---|---|---|---|
| **Ionic 9** `@ionic/core` | MIT | v9.1.0 2026-12-09 | 52.8k / 685k | CE (Stencil) + Angular/React/Vue wrappers | Mobile set, 97 component dirs (incl. non-visual). Has modal/sheet, popover, tabs, split-pane, menu, searchbar, segment, datetime, picker, toggle, range, action-sheet, alert, toast. No stepper, color well, combo box, token field, path control, column view, table. | Official: none. Community: see next row | CSS/JS animations + own gesture lib; sheet has spring-like overscroll step | Mixed (unverified per component) | None (mobile-first) | OK (Capacitor/Cordova focus; works in any webview, unverified on Tauri) |
| **@rdlabo/ionic-theme-ios27** (and `-ios26`) | MIT | ios27-v2.3.0 2026-12-02 | 187 / 4.7k (ios26: 1.2k) | CSS + JS on top of Ionic 9 | Whatever Ionic has (buttons, tab bar, segments, search, inset lists confirmed) | Styling called "Liquid Glass"; refraction not stated; live DOM shows 1 `backdrop-filter` element and 0 SVG filters on the demo index page, so mostly flat/gradient | "tab, segment, search animations" documented; springs unverified | Inherits Ionic | None | Optional Capacitor native-UI plugin (iOS only) |
| **Framework7 9** | MIT | v9.4.0 2026-11-27 | 18.8k / 56k | Own runtime + Vue/React/Svelte components; **not** custom elements (site never mentions web components) | Large mobile set (dialogs, popup, action sheet, popover, lists, tabs, panels) | "All new iOS 26 styles across all components" (v9.0.0, 2025-11-25). Flat look; maintainers' forum says refraction is "hard in pure CSS" | Swipe-back, sheets built in; spring quality unverified | No | None | OK, unverified |
| **Konsta UI 5** | MIT | v5.6.0 2026-11-27 | 4.3k / 29k | Tailwind 4 + React/Vue/Svelte components (framework-bound) | Mobile set; iOS 26 + Material 2025 themes | `Glass` component: backdrop blur + inner highlight + pointer highlight; no refraction | CSS transitions; sheets/swipe unverified | No | None | OK, unverified |
| **Onsen UI** | Apache-2.0 (npm; GitHub licence field empty) | npm 2.12.9 2026-06-16 (release PR merged same day); GitHub Releases tab newest is 2.12.8 2022-12-27 | 8.8k / 6.2k | CE-based ("on top of Web Components"), bindings for Angular, React, Vue (README) | Mobile set | None; README says "flat (iOS)" design, no iOS 26 mention found | Basic | Unverified | None | Unverified |
| **Glisse** `glisse` | MIT | 1.0.2 2026-12-01 | 2.5k / 55.6k | React only (peer react>=18) | ~25 files in `src/`: Button, Checkbox, Combobox, ContextMenu, Dialog, Input, Menu, Modal, Progress, RadioGroup, ScrollArea, SearchField, SegmentedControl, Select, Sheet, Sidebar, Slider, Spinner, Stepper, Switch, TabBar, Toolbar | Refraction (source has `useRefraction`, SVG data-URI displacement maps) | Source has `createSpring`; Sheet has `snapPoints` + drag | n/a (React) | Sidebar, toolbar, context menu, combobox exist | Chromium-first likely (source comment on "outside Chromium"); unverified |
| **Glass-HQ liquid-glass** `@glass-sdk/liquid-glass` | MIT | `latest` 0.0.2 published 2026-10-10 (CORRECTED: the 2026-12-03 date was the package's last-modified time; a `0.0.3-beta.*` line, up to beta.26, is on the `next` tag; repo pushed 2026-12-10) | 570 / 8.2k | React + vanilla; WebGL2 in a worker | Scene, Surface, Button, Toolbar, TabBar, Segmented, Menu, ContextMenu, Switch, Slider, ColorPicker, Group, ProgressiveBlur (~13) | Refraction + frost + rim light, WebGL2 | Springs, lens follows drag, 120 Hz iOS paths | n/a | Toolbar, menus; Electron named as target | Chrome/Edge 111+, Safari 17+, Firefox 117+, Electron; falls back to translucent CSS |
| **bilalgursen/liquid-glass** | MIT | pushed 2026-12-12 | 6.3k / n/a (shadcn copy-paste) | React 19 + Tailwind 4, WebGL2; Vue/Svelte/Solid/Angular "coming soon" | ~15: Button, Tabs, Slide-to-confirm, Accordion, Toaster, DateReel, RangeSlider, Switch, Checkbox, Search, Input, Select, Sheet/Modal | Refraction (WebGL lens) | Springs, droplet merge effects | n/a | None | Unverified |
| **GlassKit + GlassKit Elements** `@jungherz-de/glasskit(-elements)` | MIT | 1.44.2 2026-12-10 | 24 / 1.1k and 0.7k (verified: npm API, 685 for elements) | CSS (45 comps, README badge) + vanilla custom elements (CORRECTED: the `src/` of the published tarball registers 56 `glk-*` tags including sub-items such as list-item and menu-item; the "47" figure is the site's number, unreconciled) | Includes tab bar, segmented, sheet, split surface, modal, popover; no wrappers | Flat blur + highlights; "droplet" selection effect (4 KB JS) | Droplet drag + wobble; sheet gestures unverified | Yes (adopted stylesheets) | Rail/sidebar tab bar | Unverified |
| **liquid-dom** `@liquid-dom/*` | MIT (GitHub; npm field empty) | 0.1.1 2026-05-29; repo pushed 2026-09-06 | 2.6k / 5.4k | WebGPU, React/Three.js bindings | Renderer, not a component set | Refraction (WebGPU) | n/a | n/a | n/a | WebGPU needed |
| **cupertino-pane** (repo `tech-systems/panes`) | MIT | 1.5.4 2025-08-27 | 728 / 11.6k | Vanilla JS, any framework | One component: draggable sheet/pane | None | Gesture-driven, snap points | No | None | Fine |
| **vaul** | MIT | npm 1.1.2 2024-12-14; repo pushed 2026-12-11 | 8.9k / 32.6M | React only | One component: drawer | None | Drag, snap points; CSS ease | No | None | Fine |
| **Darwin UI** `@pikoloo/darwin-ui` (CORRECTED: npm name is scoped; plain `darwin-ui` is not this package) | MIT | v2.1.0 2026-07-18 (repo pushed 2026-11-29) | 76 | React 19 + Tailwind 4 + Framer Motion | 35+: Window, Sidebar, Modal, Popover, ContextMenu, Table, charts | "glass-morphism", no Liquid Glass | Framer Motion | No | Yes (window, sidebar) | Unverified |
| **electron-liquid-glass** | MIT | v1.1.1 2025-09-17; last commit on `main` 2025-09-30; GitHub `pushed_at` 2025-12-08 is a Dependabot branch push (verified 2026-12-13 via `gh api repos/Meridius-Labs/electron-liquid-glass/commits`, `/branches`, `/releases`) | 595 | Native binding (Electron) | Material only | Real native Apple glass (macOS 26 only) | Native | n/a | macOS only | Electron only |
| **Tauri private WebKit glass demo** | MIT | pushed 2026-08-21 | 0 | Tauri 2, private WKWebView API | Material only | Apple's own system glass, via private `-apple-visual-effect` | Native | n/a | macOS only | Private API; "not guaranteed" on other builds |

Sources (all verified):
- Ionic: https://github.com/ionic-team/ionic-framework, https://www.npmjs.com/package/@ionic/core, component list at https://github.com/ionic-team/ionic-framework/tree/main/core/src/components
- ios27 theme: https://github.com/webview-native-ui/ionic-theme-ios27 (repo moved from `rdlabo-team/ionic-theme-ios26`), https://webview-native-ui.com/projects/ionic-theme-ios27/docs/setup, demo https://ionic-theme-ios27.rdlabo.dev/
- Framework7: https://framework7.io/ ("MIT Licensed, v9.4.0 released on November 27, 2026", "Now with iOS 26 styles!"), https://github.com/framework7io/framework7/releases (v9.0.0)
- Konsta: https://konstaui.com/vue/glass, https://github.com/konstaui/konsta/releases
- Onsen: https://github.com/OnsenUI/OnsenUI (README: "on top of Web Components", "flat (iOS) and Material")
- Glisse: https://github.com/0kzh/glisse, https://glisse.kelvinzhang.ca
- Glass-HQ: https://github.com/Glass-HQ/liquid-glass (package README: browser support, reduced motion)
- bilalgursen: https://github.com/bilalgursen/liquid-glass, https://liquidglass.onemorethink.dev
- GlassKit: https://github.com/JUNGHERZ/GlassKit, https://glasskit-elements.jungherz.com
- liquid-dom: https://github.com/AndrewPrifer/liquid-dom
- cupertino-pane: https://github.com/tech-systems/panes, https://panejs.com
- vaul: https://github.com/emilkowalski/vaul
- Darwin UI: https://github.com/surajmandalcell/darwin-ui, https://darwin-ui.mandalsuraj.com
- electron-liquid-glass: https://github.com/Meridius-Labs/electron-liquid-glass
- Tauri demo: https://github.com/lennondotw/tauri-liquid-glass-demo

### 1.2 Per-candidate notes

**Ionic (official Liquid Glass).**
- Ionic 8.8 post (2026-03-06): Ionic is "not planning to ship an official Liquid Glass theme right now"; it adds hooks (CSS Shadow Parts, drag/pull events on Modal and Refresher) so community themes can do it. Verified (https://ionic.io/blog/?p=6655).
- Ionic 9 (2026-08-19) migration guide mentions no Liquid Glass or iOS 26 theme. Verified (https://ionicframework.com/docs/updating/9-0). The 9.1.0 changelog (2026-12-09) has none either. Verified (https://github.com/ionic-team/ionic-framework/releases/tag/v9.1.0).
- Ionic's own docs list only `ios` and `md` modes. Verified (https://ionicframework.com/docs/theming/platform-styles).
- Ionic is a very active project: 9.0.x patch releases weekly in Nov-Dec 2026. Verified (GitHub releases).
- Community themes carry the glass: `@rdlabo/ionic-theme-ios26` (v9.5.0, 2026-11-18) and `@rdlabo/ionic-theme-ios27` (v2.3.0). One maintainer's repo (1,035 commits, 187 stars). The "iOS 27" naming means it already targets the next OS release; HIG docs 01-07 in this repo target iOS 26. Bus factor is 1 person. Verified (npm, GitHub).
- Ionic modal sheet uses `createGesture` plus `calculateSpringStep` for rubber-banding. Verified (https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/modal/gestures/sheet.ts). This is gesture-driven, but not a full spring physics engine.
- Theme source read on 2026-12-13: `src/styles/utils/_glass.scss` builds the glass from `linear-gradient` surfaces, multi-layer inset `box-shadow` and `background-clip: border-area`; no `feDisplacementMap` or `url(#...)` filter (0 matches). `src/sheets-of-glass/animations.ts` drives the selection "stretch/move" with Ionic `createAnimation()` and `linear` easing over fixed 450 to 900 ms durations; no spring solver (no `spring` match). So refraction: No (verified, https://github.com/webview-native-ui/ionic-theme-ios27). Whether the linear keyframes are pre-sampled from a spring: unverified.
- Ionic wrappers `@ionic/react`, `@ionic/vue`, `@ionic/angular` are all 9.1.0, published 2026-12-09 (verified: npm registry).
- Native route: `logseq/stay-liquid` calls native Liquid Glass from Ionic/Capacitor (iOS only, 1 star). Verified (GitHub).

**Framework7.**
- v9 ships "All new iOS 26 styles across all components" (verified, release notes) but the site itself never says "Liquid Glass". A forum thread (June 2025) says glass needs refraction and is "hard to render in pure CSS" and doubts a rewrite. Verified (https://forum.framework7.io/t/amazing-job-framework-maintained-ios19/22889/5). That is user opinion, not an official statement.
- Not custom elements: a code search of the repo for `customElements.define` returns 0 hits; no `spring` hits either (verified: GitHub code search on framework7io/framework7). Animations are CSS transitions. The only `backdrop-filter` uses are in LESS for iOS bars, action sheets, cards and searchbar: flat blur, no SVG refraction (verified: same search, file list only; individual rules not read). Usable from other frameworks only through the official Vue/React/Svelte bindings.
- v9.0.0 release notes, 2025-11-25: "iOS theme: All new iOS 26 styles across all components" (verified: https://github.com/framework7io/framework7/releases/tag/v9.0.0). Other v9 minors: 9.1.0 2026-06-29, 9.2.0 2026-09-28, 9.4.0 2026-11-27. A "Liquid Glass" name appears nowhere in those notes.

**Konsta UI.**
- iOS 26 + Material 2025 themes; `Glass` is blur + highlight + pointer-follow highlight, iOS theme only, in Material it renders a plain element. Verified (https://konstaui.com/vue/glass: "backdrop blur and subtle inner highlights", no SVG or refraction mentioned, no springs). The page does not name the CSS property; unverified that it is `backdrop-filter`.
- `Glass` was exported publicly in v5.2.0 (2026-06-29). v5.0.0 (2025-08-18) was the major release; the doc's claim of iOS 26 styles there is unverified. Latest v5.6.0 (2026-11-27). Verified (https://github.com/konstaui/konsta/releases).
- Single maintainer in practice (nolimits4web: 757 commits; next contributor 9). Same maintainer as Framework7 (6,351 commits there; next human contributor 185). Verified (GitHub contributors API).
- Framework-bound (React / Vue / Svelte + Tailwind). The earlier "React 19 / Vue 3 / Svelte 5, Tailwind 4" peer list is **unverified**: the root `package.json` has no peerDependencies, and the per-framework packages were not opened.

**Onsen UI.** Slow maintenance, not dead: npm 2.12.9 on 2026-06-16 and repo push 2026-06-17 (verified: https://registry.npmjs.org/onsenui, GitHub API); the GitHub Releases list stops at 2.12.8 (2022-12-27). README says "pure Javascript (on top of Web Components)", "flat (iOS) and Material", bindings for Angular, React, Vue; no Liquid Glass or iOS 26 mention (verified: https://github.com/OnsenUI/OnsenUI). Flat pre-iOS-26 look. Component count: unverified (could not locate the elements directory by path). Not a candidate.

**Glisse.**
- Closest to "looks like Apple" among React kits (refraction, spring, sheet with snap points, sidebar, toolbar, context menu). Verified in source (https://github.com/0kzh/glisse/tree/main/src).
- Created 2026-10-23, v1.0.2, 1 maintainer. React only, so not usable from other frameworks without a rewrite. 907 KB unpacked on npm. Verified (npm).

**Glass-HQ/liquid-glass.**
- Best technical glass engine found: WebGL2 renderer in a worker, one look on Chrome/Safari/Firefox/Electron, reduced-motion fallback, fallback to translucent CSS when WebGL2 or OffscreenCanvas is missing. Verified (package README, "Browser support").
- v0.0.2, very new (created 2026-10-06), React + vanilla only. The renderer is a good idea to study; the cost is a GPU canvas for every glass element and the page-capture approach (unverified performance).

**GlassKit Elements.**
- Only true custom-element glass kit found (47 components, Shadow DOM, adopted stylesheets). Verified (https://glasskit-elements.jungherz.com).
- Glass is CSS blur and highlights, not refraction (README says "glassmorphism"). No React/Vue wrappers mentioned. Spring physics not mentioned except the droplet. 1.1k weekly downloads, single maintainer. Licence of the Elements package: MIT per npm.

**Apple.**
- Apple Design Resources: Figma/Sketch UI kits (iOS 27, macOS 27, watchOS 26, visionOS 26), SF fonts, SF Symbols 27, Icon Composer. No web kit. Verified (https://developer.apple.com/design/resources/).
- Apple's Liquid Glass docs say standard SwiftUI/UIKit/AppKit components adopt glass automatically (https://developer.apple.com/documentation/technologyoverviews/liquid-glass). Nothing for the web.
- WebKit has a private `-apple-visual-effect: -apple-system-glass-material` that a Tauri demo enables through a private `WKPreferences` setter; it only works on macOS WKWebView and may break between OS builds. Verified (https://github.com/lennondotw/tauri-liquid-glass-demo).

**Not candidates (checked, rejected).**
- HeroUI (Apache-2.0, 31k stars): React; no iOS theme verified. Unverified for any Apple look.
- Small or stale glass demos: `rdev/liquid-glass-react` (6.9k stars, last push 2025-06-13), `shuding/liquid-glass` (SVG shader snippet, 2026-03-26), `dashersw/liquid-glass-js` (2025-06-12), `lucasromerodb/liquid-glass-effect-macos`. Effects, not component sets. Verified (GitHub).
- Smaller kits seen in search and not opened: `@avenra/liquid-glass`, `@zakisheriff/liquid-glass` (React), `liquid-web` (last publish 2025-06-14, 61 weekly downloads), `kodlyft/liquid-ui` (Vue, 1 star), `nico-glass-kit` (4 stars). Unverified beyond metadata.
- React Native/Flutter/Compose liquid-glass libs (callstack, flutter_liquid_glass, AndroidLiquidGlass): not web.

### 1.3 Candidates added by the 2026-12-13 fact-check (missed in the first draft)

All data from the GitHub and npm APIs on 2026-12-13 plus source reads. "CE" = real custom elements. None has been viewed (see section 2).

| Library | Licence | Version / pushed | Stars / npm weekly | Tech | Components | Glass | Springs / gestures (from source) | Shadow DOM | Desktop |
|---|---|---|---|---|---|---|---|---|---|
| **glassy-liquid** (`glassy-liquid`, 9und30) | MIT | npm 0.1.0 2026-10-18 (only version; repo pushed 2026-12-11, tag v0.1.0) | 26 / 1.2k | CE + React + Vue + Svelte bindings from one spec table, 36 kB gzip, 0 deps, 1 maintainer (10 of 12 commits) | 19: button, switch, slider, segmented, tab bar, menu, toolbar, search, sheet, progressive blur, surface, scene, group | Refraction via SVG displacement on Chromium page backdrop; on Safari/iOS/Firefox only inside `<glass-scene>` (WebGL for media, content filter for DOM), else frosted CSS | `src/core/spring.ts`: analytic damped spring with SwiftUI `duration`/`bounce`, "every gesture can retarget mid-flight while preserving velocity"; `sheet.ts`: detents, grabber, pointer drag, swipe-to-dismiss | Yes (8 `attachShadow` hits in `src/components`) | Electron listed as refraction browser; no macOS controls |
| **liquid-gpu** (`nshelia/liquid-gpu`) | **none**: no LICENSE file, root `package.json` `private`, README task list says "Choose a license" | pushed 2026-11-19, created 2026-11-19; **not on npm** | 6 / n/a | React 19 only; WebGPU + HTML-in-Canvas on Chrome, CSS `backdrop-filter` fallback elsewhere; 2 contributors | about 70 `.tsx` components (77 files): NavigationStack, NavBar, TabView, Toolbar, Sheet, FullScreenCover, List with swipe and edit/reorder, ScrollView with rubber band, Form, Picker, WheelPicker, Menu, ContextMenu, Alert, Toast, SearchBar, controls, charts, chat | Real glass shader (SDF lens, rim, aberration) in Chrome; blur fallback in Safari/Firefox | `packages/core/src/springs.ts` (UIKit closed-form spring plus SwiftUI duration/bounce, retarget impulse), `gestures.ts` (pop, sheet, swipe-action, refresh rules). Constants cite a private "uikit-internals" extraction of compiled UIKit that is not in the repo | n/a | A `?desktop` demo flag exists; sidebar/table/outline not found |
| **amazing-glass** (`tomacco/amazing-glass`) | MIT | 0.1.0, pushed 2026-10-12; **not on npm** (`npm i github:tomacco/amazing-glass`) | 48 / n/a | CE + React + Vue; no Shadow DOM (0 `attachShadow`) | 10: glass, button, switch, slider, segmented, tab-bar, menu, sheet, alert, search, toolbar | Refraction via SVG displacement; **Chromium only**, Safari/Firefox get frost fallback (README support table). Calibrated against Apple's `.glassEffect` on macOS 27 (error 2.02 / 255, author's own number) | CSS `linear()` easing curve named `SPRING` (a fixed sampled curve, not a physics solver); sheet has detent drag | No | not stated |
| **gentpan/liquidglass** | MIT | pushed 2026-11-11, no npm package found | 45 / n/a | CE (`lg-switch`, `lg-slider`, `lg-segmented`, `lg-button`, `lg-navbar`, menu bar) plus `lg-*` engine, 61 kB `components.js` | about 10 to 15 (`lg-` tags in README) | Refraction via SVG `feDisplacementMap` on the element's own pixels, designed to render in Chrome, Safari and Firefox | `components.js` has a spring helper (25 hits for spring/velocity) | No (0 `attachShadow`) | Menu bar |
| **hwyuanzi/LiquidGlass-UI** | MIT | pushed 2026-07-30 | 10 / n/a | CE + Shadow DOM, plain JS+CSS, 0 deps | not counted | Optional `feDisplacementMap` edge lens; default is specular/blur | "short decelerating transition" (no spring) | Yes | not stated |
| **simple-liquid-glass** | MIT | 6.0.0 2026-11-12 | 31 / 2.0k | React (main), optional separate web component | Effect plus one interactive component | WebGL refraction on phones, SVG optics on desktop | n/a | n/a | n/a |
| **MuhammadaliMS/liquid-glass** | not stated by API | pushed 2026-11-05 | 31 / n/a | `<liquid-glass>` web component | Effect, not a kit | Ray-traced WebGL glass | n/a | n/a | n/a |
| **silica-ui** | MIT | 0.1.1 2026-12-06 | n/a / 589 | "Web Components for Vanilla JS, React 18 & 19, Vue 3, Angular 17+" (npm description) | unverified | "Spatial Optical Glass" (npm description only; README not read) | unverified | unverified | unverified |
| **open-glass-ui** | MIT | 0.5.1 2026-11-07 | 45 / 3.9k | React + "the web" | 40 (README) | optical rendering | unverified | n/a | n/a |
| **seunghan91/ios27-design-system** | MIT | pushed 2026-07-31 | 46 / n/a | Copy-paste CSS+JS tokens and recipes (36 component specs, 48 page recipes), not a package | specs, not elements | iOS 27 tokens | n/a | n/a | n/a |

Rejected after reading the README head: `einui/einui` (React + Radix + Tailwind registry, 164 stars), `swiftuijs/ui` (React), `truncgil-uxigl`, `quick-liquid`, `terminoir` (Svelte), `@onlymoein/liquidglass` (React), `@bloxwap/hig` (React), `react-cupertino-ui` (React). `@webview-native-ui/engine` (87k weekly downloads, same org as the ios27 theme) is a Capacitor/Cordova plugin helper for placing native UI, not a component set. `@ui-sdk/web` (vercel-labs, Apache-2.0) is not Apple-styled. No Apple, WebKit or W3C web kit exists.

Sources: https://github.com/9und30/glassy-liquid (+ `src/core/spring.ts`, `src/components/sheet.ts`, README "Browser support"), https://github.com/nshelia/liquid-gpu (+ `ARCHITECTURE.md`, `packages/core/src/springs.ts`, `gestures.ts`), https://github.com/tomacco/amazing-glass, https://github.com/gentpan/liquidglass, https://github.com/hwyuanzi/LiquidGlass-UI, https://www.npmjs.com/package/glassy-liquid, https://www.npmjs.com/package/silica-ui. All verified for the fields shown, except where a cell says unverified.

## 2. What I could and could not judge visually

**Update 2026-12-13 (fact-check): visuals are still unjudged.** The preview tool opened liquid.shelia.me at 430x900 but every screenshot call failed with "The browser is not producing screenshot frames" (tab not visible to any client), and `requestAnimationFrame` never fires in that hidden tab (a 2 s frame-count script timed out), so fps cannot be measured either. No screenshots exist; no screenshot paths to list. What the fact-check did read from liquid.shelia.me over the DOM: Chrome 152 UA, `navigator.gpu` present, 0 `<canvas>` elements and `requestPaint` undefined (so the demo ran its CSS fallback, not the WebGPU path), 6 elements with a computed `backdrop-filter`, and a page listing Glass, Lists, Scroll, Toolbar, Sheet. The glassy-liquid, amazing-glass, gentpan, Konsta and Framework7 demos were not opened. The author of liquid-gpu publishes its own screenshots in its README (not independently viewed). All of the below is the original author's text and stays valid.

- I opened the Ionic iOS 27 demo (https://ionic-theme-ios27.rdlabo.dev/) in a 430x900 preview. **I could not take a screenshot**: the preview tool reported "The browser is not producing screenshot frames." So I cannot describe how it looks, how it animates, or whether it hits 60 fps.
- What I did read from the live DOM: real Ionic custom elements (`ion-app`, `ion-tabs`, `ion-tab-bar`, `ion-modal`, `ion-split-pane`, `ion-toggle` and others), settings for "iPhone Duo Mode", "Dark Mode" and "Native UI", and exactly 1 element with a computed `backdrop-filter` and 0 SVG `<filter>` elements on the index route. That suggests the glass is drawn mostly with gradients and shadows plus little real blur on that page. Unverified: other routes.
- I did not open demos of Glisse, Glass-HQ, bilalgursen, GlassKit, Konsta or Framework7. Their visual quality and frame rate are **unverified**. Claims about refraction come from source and READMEs only.
- Accessibility, bundle size per component and tree-shaking: not measured for any candidate. Only npm unpacked sizes are known (Ionic core 21 MB, Framework7 14.8 MB, Glisse 0.9 MB, GlassKit Elements 4.4 MB; unpacked, not gzipped).

## 3. Fit against the target

| Requirement | Ionic + ios27 theme | Framework7 | Konsta | Glisse | Glass-HQ | GlassKit Elements |
|---|---|---|---|---|---|---|
| True custom elements, any framework | Yes | No | No | No | No | Yes |
| React and Vue wrappers | Yes | Yes (+Svelte) | Yes | React only | React only | None |
| Broad HIG set (controls + navigation) | Medium, mobile only | Medium | Medium | Medium, desktop-leaning | Small | Medium |
| Real refraction | No (unverified) | No | No | Yes | Yes | No |
| Springs, interruptible gestures | Partial | Partial | Weak | Probable | Probable | Partial |
| macOS-style components | No | No | No | Some | Some | Some |
| Maturity (age, maintainers) | High | High | Medium | 2 months, 1 dev | 2 months, 1 dev | 9 months, 1 dev |
| Desktop webview (Electron/Tauri) | Works, mobile UX | Same | Same | Chromium-first | Electron named | Unverified |

## 4. Options

### (a) Adopt one as is

- **Which:** Ionic 9 + `@rdlabo/ionic-theme-ios27` (or `-ios26`).
- **Gets:** custom elements with React/Vue wrappers, a large mobile set, active core (weekly releases), MIT.
- **Missing:** refraction glass, macOS desktop components (sidebar patterns beyond split-pane/menu, table, outline/column view, path control, token field, stepper, color well, combo box), spring-first motion, Shadow DOM guarantees for your theming.
- **Main risk:** the look and feel is controlled by a one-person community theme. Ionic itself says it will not ship an official glass theme. The theme is named iOS 27, so it can drift from the iOS 26 HIG you documented.
- **Fit:** works only if the goal is "mobile app that looks close to iOS 26". Does not meet the desktop and Liquid Glass depth goals.

### (b) Build on top of, or fork, one

- **b1. Fork/extend Ionic + ios27 theme.** Keep Ionic's gestures, routing and components; replace theme and add components.
  - Would be missing: all glass refraction, macOS components, Apple spring engine, many HIG controls.
  - Risk: Ionic is 21 MB unpacked, Stencil-based, with its own conventions; you inherit its whole API surface and release rhythm, and the theme author's choices. A fork diverges quickly.
- **b2. Build on GlassKit Elements.** Already custom elements with Shadow DOM and 47 components under MIT.
  - Would be missing: refraction, spring engine, gesture-driven sheets/swipe-back, React/Vue wrappers.
  - Risk: single maintainer, 685 weekly downloads, CSS-only glass; you would rewrite most of the internals anyway.
- **b3. Build on Glisse or Glass-HQ.** Best glass and motion, but React-only. Would need a framework-neutral rewrite of the same ideas, which is option (c).

### (c) Build new, borrow ideas and pieces (recommended)

All pieces below are MIT, so they are licence compatible with an MIT or similar project. Keep notices when copying code. Check the Apache-2.0 notice requirement if you take anything from HeroUI (not recommended).

| Borrow | From | What |
|---|---|---|
| Refraction displacement-map approach, SVG-filter fallbacks | Glisse (`src/internal/refraction.ts`, `optics.ts`) | Study; port to a framework-neutral module |
| WebGL2-worker renderer, fallback ladder, reduced motion, 120 Hz tricks | Glass-HQ | Study; decide if GPU glass is worth the cost |
| Spring primitive, press/hold, snap-point sheet | Glisse (`spring.ts`, `press.ts`, `sheet.tsx`) | Port |
| Gesture model for sheets/modals and rubber-band | Ionic (`modal/gestures/sheet.ts`, `swipe-to-close.ts`) | Study; MIT |
| Shadow-DOM styling approach (adopted stylesheets, tokens) | GlassKit Elements | Study; MIT |
| Droplet tab/segmented selection (4 KB JS) | GlassKit | Port |
| Snap-point pane logic | cupertino-pane / vaul | Study; MIT |
| Native system glass for desktop shells | `electron-liquid-glass`; Tauri WKWebView private-API demo | Optional per-shell adapter, macOS 26+ only, private API risk |

- **Main risk:** scope and time. The HIG list in docs 05 and 06 is about 60 components, and none of the existing kits combines refraction, springs, custom elements and desktop controls. Refraction cost on low-end GPUs and non-Chromium browsers remains an open engineering question (Glass-HQ's fallback shows one answer).
- **Mitigation:** build the glass material and the spring/gesture core first as framework-neutral modules, ship 6-8 components, then review.

## 5. Recommendation

1. Choose **(c)**. No candidate meets "custom elements + refraction + springs + desktop components + broad HIG coverage". (First draft wrongly added "every one that has a good glass look is React-only"; glassy-liquid, amazing-glass and gentpan/liquidglass are custom-element kits with refraction. They fail on breadth and desktop controls, not on element type. See sections 1.3 and 7.4.)
2. Keep **Ionic + ios27 theme** as a quick-start fallback if a mobile prototype is needed sooner (option a).
3. Re-check this list in 3 to 6 months. Glisse, Glass-HQ and bilalgursen did not exist before October 2026, so the field is moving quickly. A framework-neutral entrant could appear.

## 6. Open questions

1. Is a Liquid Glass look with real refraction a must-have, or is Konsta/Ionic-style blur acceptable for v1? This decides (a) versus (c).
2. Which Apple release do the visuals target: iOS/macOS 26 (per docs 01-07) or the iOS 27 look that the Ionic theme and Apple's current UI kits use?
3. Is GPU-based glass (WebGL2/WebGPU) acceptable for performance, battery and accessibility, or must the core be CSS/SVG only?
4. Should desktop shells use OS-native glass (Electron binding, private WKWebView API) as an optional layer, given private-API and macOS-only constraints?
5. Is it fine to depend on or fork a one-maintainer project, or must anything borrowed be copied and owned in-repo?
6. Which browsers must work: Chromium and Safari only, or Firefox too? (Glass-HQ claims Firefox 117+, unverified by me.)
7. Do you want a visual check of the top demos (Glisse, Glass-HQ, Ionic ios27) on a real screen, since I could not capture screenshots? (Still open after the fact-check; add glassy-liquid, amazing-glass and liquid-gpu to that list.)
8. (Added by the fact-check, not decided.) Is a 19-component custom-element glass core such as glassy-liquid acceptable as a dependency or fork base for the glass and spring layer, with the remaining ~40 HIG components built on top? Or must the glass layer be owned in-repo?
9. (Added by the fact-check, not decided.) liquid-gpu has no licence and derives its constants from an extraction of compiled UIKit. Is reading it for ideas acceptable, given nothing can be copied from it?

## 7. Verification log (2026-12-13)

Method: GitHub REST API, npm registry and download API, raw source files, and WebFetch on vendor pages, all on 2026-12-13. Raw API dumps were kept outside the repo. No subagents. No screenshots (see section 2).

### 7.1 Per-library result

| Library | Exists | Licence | Version/date | Activity | Real CE | Glass | Animation (source) | Result |
|---|---|---|---|---|---|---|---|---|
| Ionic 9 | yes | MIT | 9.1.0 2026-12-09 | 52.8k stars, pushed 2026-12-12 | yes (97 component dirs) | none official | `createGesture` + `calculateSpringStep` rubber band in `modal/gestures/sheet.ts` | confirmed |
| ionic-theme-ios27 | yes (repo moved to `webview-native-ui`) | MIT | ios27-v2.3.0 2026-12-02 | 187 stars, 1 npm maintainer | inherits Ionic | gradients + box-shadow, no displacement filter | `linear` easing, no spring solver | confirmed; refraction "No" is now verified in source |
| Framework7 9 | yes | MIT | 9.4.0 2026-11-27 | 18.8k, pushed 2026-12-02 | no (0 `customElements.define`) | iOS 26 styles, flat blur | CSS transitions, 0 `spring` hits | confirmed; verified now rather than "site text only" |
| Konsta UI 5 | yes | MIT | 5.6.0 2026-11-27 | 4.3k, same maintainer as F7 | no | `Glass` = blur + highlight | no springs on the Glass page | confirmed; peer-version list unverified |
| Onsen UI | yes | Apache-2.0 | npm 2.12.9 2026-06-16 | 8.8k, pushed 2026-06-17 | yes | none | not read | corrected ("maintenance mode, last release 2022" was only the GitHub Releases tab) |
| Glisse | yes | MIT | 1.0.2 2026-12-01 | 2.5k, created 2026-10-23, 1 maintainer | no (React, peer react>=18) | refraction files `optics.ts`, `refraction.ts` | `spring.ts`: stiffness/damping, `set(target, instant, velocity)` | confirmed |
| Glass-HQ | yes | MIT | 0.0.2 **2026-10-10** | 570, pushed 2026-12-10 | no (React + vanilla) | WebGL2 refraction | `core/spring.ts`, `motion/slider.ts`, `motion/switch.ts` | corrected (date) |
| bilalgursen | yes | MIT | pushed 2026-12-12, created 2026-10-29 | 6.3k | no | WebGL refraction | `controls/glass/physics.ts`; README says "springs" | confirmed; "Vue/Svelte/Solid/Angular coming soon" verified in README |
| GlassKit Elements | yes | MIT | 1.44.2 2026-12-10 | 24 stars, 1 maintainer | yes (56 `glk-*` tags) | CSS blur, droplet JS | no spring code (0 `spring` hits in `src/`) | corrected (count; spring "partial" downgraded to droplet CSS/JS only) |
| liquid-dom | yes | MIT (GitHub) | 0.1.1 2026-05-29 | 2.6k, pushed 2026-09-06 | no | WebGPU | n/a | corrected (licence, push date) |
| cupertino-pane | yes | MIT | 1.5.4 2025-08-27 | 728, pushed 2026-12-03 | no | none | gesture-driven | confirmed |
| vaul | yes | MIT | 1.1.2 2024-12-14 | 8.9k, 32.6M weekly | no | none | drag, snap points | confirmed |
| Darwin UI | yes | MIT | 2.1.0 2026-07-18 | 76 stars | no | glassmorphism | Framer Motion (not read) | corrected (npm name `@pikoloo/darwin-ui`) |
| electron-liquid-glass | yes | MIT | v1.1.1 2025-09-17, last commit on `main` 2025-09-30 (doc 07 was right), `pushed_at` 2025-12-08 = Dependabot branch (this doc was also right) | 595 | n/a | native | native | confirmed; both dates reconciled 2026-12-13 |
| Tauri glass demo | yes | MIT | pushed 2026-08-21 | 0 stars | n/a | private WKWebView API | native | confirmed |
| Apple web kit | none exists | n/a | n/a | n/a | n/a | n/a | n/a | confirmed: https://developer.apple.com/design/resources/ lists Figma/Sketch kits (iOS 27, macOS 27, watchOS 26, visionOS 26, tvOS 18), fonts, SF Symbols 27, Icon Composer, templates, Parallax Previewer; no web resource |

Counts for the 16 rows: **10 confirmed, 6 corrected** (Onsen, Glass-HQ, GlassKit Elements, liquid-dom, Darwin UI, plus the Apple "quote"). Items that stay **unverified**: Ionic Shadow DOM per component; Tauri/Electron behaviour of Ionic, F7, Konsta; Konsta React/Vue/Svelte peer versions; Onsen component count; whether Ionic theme keyframes are sampled springs; every fps, visual quality and performance claim; Glass-HQ Firefox 117+ claim (README only); GlassKit "47" figure; bundle sizes beyond npm `unpackedSize`.

### 7.2 Specific re-checks asked for

- **Framework7 v9 iOS 26 styles:** confirmed. v9.0.0 (2025-11-25) release note "All new iOS 26 styles across all components" (https://github.com/framework7io/framework7/releases/tag/v9.0.0). Not custom elements; flat CSS, not refraction.
- **Konsta UI:** current is 5.6.0 (2026-11-27). Glass component exported in 5.2.0 (2026-06-29). Backdrop blur and highlights; no refraction (https://konstaui.com/vue/glass).
- **Ionic's statement on glass:** confirmed. Ionic 8.8 post, 2026-03-06: "While we are not planning to ship an official Liquid Glass theme right now" (https://ionic.io/blog/?p=6655). Nothing newer found in 9.0 or 9.1 notes (checked by the first author; not re-read here).
- **Onsen UI:** see table; flat iOS, no iOS 26.
- **Apple-published web kit:** none (verified, link above).

### 7.3 Additions

Added in section 1.3: glassy-liquid, liquid-gpu, amazing-glass, gentpan/liquidglass, hwyuanzi/LiquidGlass-UI, simple-liquid-glass, MuhammadaliMS/liquid-glass, silica-ui, open-glass-ui, seunghan91/ios27-design-system. Searches used on npm and GitHub: "liquid glass web components", "ios 26 web components", "ios 27 components", "cupertino web components", "macos ui web components", "glass web components", "liquid glass ui kit", "apple hig components", "liquid glass component library". Search is lexical and ranked by stars or recency, so more small kits may exist.

### 7.4 Re-test of the verdict

**Is there a library with broad HIG coverage AND true Liquid Glass AND spring/gesture animation AND custom elements? No.**

| Candidate | Broad HIG | Real glass | Springs + gestures | Custom elements | Missing |
|---|---|---|---|---|---|
| liquid-gpu | yes (about 70) | yes (Chrome shader; blur elsewhere) | yes (UIKit-derived) | **no (React 19 only)** | CE, wrappers, licence (none), npm package, desktop controls; 3 weeks old, 2 contributors |
| glassy-liquid | **no (19)** | yes (Chromium page; scene elsewhere) | yes (retargetable analytic springs, sheet detents) | yes (+ React/Vue/Svelte) | navigation stack, lists, forms, pickers, dialogs, desktop controls; npm 0.1.0, 1 maintainer, 2 months |
| amazing-glass | no (10) | yes (Chromium only) | partial (CSS `linear()` curve) | yes (no Shadow DOM) | same gaps, not on npm |
| Ionic + ios27 theme | yes (97 dirs, mobile) | **no (gradient/shadow)** | partial (gesture lib; linear keyframes) | yes | refraction, desktop controls, real springs |

**Strongest adopt case:** glassy-liquid as the glass and motion layer (custom elements, framework wrappers, refraction, MIT, SwiftUI-style spring model with velocity retargeting), with the rest of the set built on it. It lacks about 40 of the roughly 60 HIG components in docs 05 and 06, all desktop/macOS controls, a navigation stack with interactive pop, and has one maintainer and a 0.1.0 version. If breadth matters more than element type, the strongest case is liquid-gpu, which lacks a licence and custom elements. Neither is a drop-in. The verdict "build new, borrow pieces" **holds**; the borrow list should lead with glassy-liquid, not Glisse or GlassKit. The "Ionic plus community glass theme as fallback" holds only for flat, non-refractive glass.

### 7.5 Edits made to this document

Verdict section rewritten (false "React-only" claim removed); table fixes for Glass-HQ, liquid-dom, Darwin UI, GlassKit, Onsen; Konsta, Framework7, Ionic-theme and Onsen notes; new section 1.3; section 2 header update; recommendation point 1; open questions 8 and 9 added (not decided). Sections 3 and 4 were not rewritten: their table columns do not include the added candidates, so read them together with 1.3 and 7.4.
