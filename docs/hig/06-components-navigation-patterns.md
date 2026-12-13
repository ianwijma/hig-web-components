# 06 - Container components, navigation, presentation, patterns

Scope: container-level HIG components (navigation and search, presentation, layout and organization), macOS chrome, and the HIG "Patterns" that affect component design. Control-level components (buttons, toggles, pickers, text fields, menus) are covered elsewhere.

Prefix: `hig-` is a **neutral placeholder** (see Open questions).

## 0. Method and source quality

- Source: HIG JSON at `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<slug>.json`, fetched and re-checked 2026-12-13 (see "Verification log" at the end). Latest change-log entries: Tab bars "June 8, 2026: Updated terminology and art", "December 16, 2025: Updated guidance for Liquid Glass"; Sidebars "June 8, 2026: Updated guidance for sidebar icon colors, and clarified guidance for the adaptable sidebar style"; Scroll views "June 8, 2026: Updated guidance for scroll edge effects"; Sheets "March 24, 2026: Updated guidance for button placement".
- Evidence tags used below:
  - **[HIG]** stated on the HIG page (URL given).
  - **[HIG-num]** a concrete number on the HIG page.
  - **[APPLE-DOC]** stated in Apple UIKit/AppKit/SwiftUI documentation JSON (`developer.apple.com/tutorials/data/documentation/...`), URL given.
  - **[3P: name]** a number published in an open-source reimplementation (Ionic, Framework7). This is a third-party APPROXIMATION of Apple's look, not an Apple measurement. Useful as a starting token, never as ground truth.
  - **[PRESS/FORUM]** a single press article or developer-forum post. Weak evidence.
  - **[unverified]** no source found. Needs measurement from Apple's design kit or a device/simulator. No unmarked number may remain in this file.
- Finding (re-confirmed 2026-12-13): the HIG gives almost no pixel metrics for these containers, and the UIKit/AppKit documentation JSON pages (sheet presentation controller, detents, tab bar, navigation bar, table view, split view item, popover) contain no default sizes either. The only Apple-published numbers are the few [HIG-num] ones. Everything else is a measurement task. The measurement list is in section 7.
- Apple Design Resources (`https://developer.apple.com/design/resources/`) are readable as a page without login, but as of today the UI kits it lists are **iOS 27 / iPadOS 27** and **macOS 27** (Figma community files and Sketch cloud links). The Figma links return HTTP 403 to a headless fetch and the Sketch links are a JavaScript app that needs the Sketch client. No iOS 26 / macOS 26 kit is offered any more. So the kits cannot be read by this tooling, and they describe 27, not 26 (see Open question 16).
- Pages that no longer exist as separate HIG pages (fetch returns HTML, not JSON): `navigation-bars` (folded into Toolbars; "in iOS, a navigation-specific toolbar is sometimes called a navigation bar") and `inspectors` (folded into Panels and Split views, see 3.4 and 3.9). `lockups` exists but is tvOS only.
- Base URL for all links: `https://developer.apple.com/design/human-interface-guidelines/<slug>`.
- Verified: `navigation-bars` and `inspectors` indeed return HTML (no JSON). The Toolbars page change log says "June 9, 2025: ... incorporated navigation bar guidance". Panels page says an inspector may be shown as a Split views pane. `lockups` is tvOS only ("Not supported in iOS, iPadOS, macOS, visionOS, or watchOS").
- The root `.../human-interface-guidelines/human-interface-guidelines.json` returned HTTP 404 (SPA HTML shell) on 2026-12-13. The page lists were taken from `components.json`, `patterns.json` and the eight per-category files (`content`, `layout-and-organization`, `menus-and-actions`, `navigation-and-search`, `presentation`, `selection-and-input`, `status`, `system-experiences`), all of which return JSON.

### 0.1 Coverage audit (2026-12-13)

Source: `components.json` (8 categories) and `patterns.json` (28 pages), plus each category JSON. "05" = `05-components-controls.md`, "06" = this file.

| Category | Pages | Where covered |
|---|---|---|
| Content | charts, image-views, text-views, web-views | 05 |
| Layout and organization | boxes, collections, column-views, disclosure-controls, labels, lists-and-tables, lockups, outline-views, split-views, tab-views | 06 (5.x, 2.4, 2.5); labels in 05 |
| Menus and actions | activity-views, buttons, context-menus, dock-menus, edit-menus, home-screen-quick-actions, menus, ornaments, pop-up-buttons, pull-down-buttons, the-menu-bar, toolbars | 05 except: toolbars, dock-menus, the-menu-bar (06); **home-screen-quick-actions, ornaments were in neither doc: now 0.2** |
| Navigation and search | path-controls, search-fields, sidebars, tab-bars, token-fields | 06 except token-fields (05 + 2.7) |
| Presentation | action-sheets, alerts, page-controls, panels, popovers, scroll-views, sheets, windows | 06 |
| Selection and input | color-wells, combo-boxes, digit-entry-views, image-wells, pickers, segmented-controls, sliders, steppers, text-fields, toggles, virtual-keyboards | 05 except **image-wells (in neither doc; macOS control, add to 05 owner)** |
| Status | activity-rings, gauges, progress-indicators, rating-indicators | 05 |
| System experiences | app-shortcuts, complications, controls, live-activities, notifications, snippets, status-bars, top-shelf, watch-faces, widgets | complications, widgets, controls in 05/01; **status-bars, app-shortcuts, live-activities, snippets, top-shelf, watch-faces were in neither doc: now 0.2** |
| Patterns (25) | charting-data, collaboration-and-sharing, drag-and-drop, entering-data, feedback, file-management, going-full-screen, launching, live-viewing-apps, loading, managing-accounts, managing-notifications, modality, multitasking, offering-help, onboarding, playing-audio, playing-haptics, playing-video, printing, ratings-and-reviews, searching, settings, undo-and-redo, workouts | 13 were in section 6; **7 added (section 6 and 0.2)**; the rest are out of component scope (0.2) |

### 0.2 Items that fell between the docs (added 2026-12-13)

| Page | Relevant platforms | Component implication | Tier |
|---|---|---|---|
| [status-bars](https://developer.apple.com/design/human-interface-guidelines/status-bars) | iOS, iPadOS only [HIG] | OS-owned. Status bar background is transparent by default, so content under it must not look interactive; HIG says prefer a **scroll edge effect** (blurred view) behind it; hide temporarily for full-screen media, never permanently. Library: `env(safe-area-inset-top)` plus the `hig-scroll-view` top edge effect. No component. | Skip (OS), covered by `hig-scroll-view` |
| [offering-help](https://developer.apple.com/design/human-interface-guidelines/offering-help) | all | Tips: **popover tip** (preserve content flow) or **inline tip** (keep surrounding info visible); tips for simple features (3 or fewer actions), short and actionable; tooltips on macOS: start with a verb, no control name repeat, sentence case, context-sensitive. Library: `hig-tip` = `hig-popover` or inline callout variant; tooltip is control-level (05). | P2 |
| [file-management](https://developer.apple.com/design/human-interface-guidelines/file-management) | iOS, iPadOS, macOS (document apps) | Open/save UI: prefer system open/save panels; auto-save; custom file browser must follow Files/Finder model; save dialog may take an accessory view; "Untitled" default name. Library: none in v1. Shell opens native dialogs. | Skip (OS/shell) |
| [managing-accounts](https://developer.apple.com/design/human-interface-guidelines/managing-accounts) | all | Delay sign-in; Sign in with Apple or passkeys; name the auth method on buttons ("Sign In with Face ID"); in-app account deletion. Library: sign-in is app content built from list/form rows. | Recipe only |
| [collaboration-and-sharing](https://developer.apple.com/design/human-interface-guidelines/collaboration-and-sharing) | iOS, iPadOS, macOS, visionOS | Share sheet (see activity-views in 05); **collaboration popover** with three sections; permission summary phrases ("Only invited people can edit"). Library: share = Web Share API / activity view in 05; collaboration popover is app-specific. | Skip |
| [printing](https://developer.apple.com/design/human-interface-guidelines/printing) | iOS, iPadOS, macOS | OS print panel. `window.print()` in web. | Skip (OS) |
| [ratings-and-reviews](https://developer.apple.com/design/human-interface-guidelines/ratings-and-reviews) | App Store feature | System prompt, OS-owned. | Skip |
| [charting-data](https://developer.apple.com/design/human-interface-guidelines/charting-data) | all | Companion to Charts (05). | 05 owner |
| [home-screen-quick-actions](https://developer.apple.com/design/human-interface-guidelines/home-screen-quick-actions) | iOS | OS menu on app icon (title, icon, optional subtitle). PWA manifest `shortcuts` is the web analogue. | Skip (OS) |
| [ornaments](https://developer.apple.com/design/human-interface-guidelines/ornaments) | visionOS only | Skip (visionOS out of scope; Open question 12). | Skip |
| image-wells, app-shortcuts, live-activities, snippets, top-shelf, watch-faces | macOS control / OS surfaces / tvOS / watchOS | Not container components for a web library. | Skip |
| live-viewing-apps, playing-audio, playing-video, playing-haptics, workouts | tvOS/watchOS/media | Not container-component relevant (haptics cross-linked in 02). | Skip |

## 1. Cross-cutting rules (apply to every container)

| Rule | Source | Consequence for the library |
|---|---|---|
| Liquid Glass is a functional layer for controls and navigation (tab bars, sidebars, toolbars) floating above the content layer. Do NOT use it in the content layer. | [HIG materials](https://developer.apple.com/design/human-interface-guidelines/materials) | Glass only on bars, sidebars, floating controls, sheets chrome. Lists, cards, backgrounds use standard (non-glass) surfaces. Provide a `--hig-*` token split: glass vs. standard material. |
| Two glass variants: regular (blurs and adjusts luminosity, legible) and clear (highly translucent, only over media). Clear over bright content: add dimming layer of 35% opacity. | [HIG-num materials](https://developer.apple.com/design/human-interface-guidelines/materials) | Ship `regular` as default; `clear` variant + optional 35% dim token. |
| Scroll edge effect separates floating bars from scrolling content (iOS, iPadOS, macOS). Styles: automatic (default), soft, hard. Automatic gives a more opaque separation for top toolbars with many controls, text outside glass controls, and pinned table headers; soft needs legibility testing. Only when a scroll view is behind floating UI; not decorative. One effect per view; per pane in split views, keep heights aligned. SwiftUI: "soft" is subtler, "hard" a more opaque linear boundary ([APPLE-DOC ScrollEdgeEffectStyle](https://developer.apple.com/tutorials/data/documentation/swiftui/scrolledgeeffectstyle.json)). | [HIG scroll-views](https://developer.apple.com/design/human-interface-guidelines/scroll-views) | A shared `hig-scroll-view` primitive provides the edge effect for any bar overlapping it. |
| Standard controls have corner radii concentric with bar corners; custom ones must be concentric too. | [HIG toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars) | Radius tokens must be derived (`inner = outer - padding`), not hardcoded. |
| Layout adapts by size class (compact/regular) of available space, not device or orientation. Functionality stays the same; amount visible changes. Verified: size classes exist for iOS/iPadOS (and tvOS/visionOS), on **two axes** (horizontal and vertical), set from device, window configuration and multitasking state; macOS has no size classes, so the library must derive them from container size. | [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout) | Use **container queries**, not media queries, so shells inside Electron/Tauri windows or embedded panes adapt. Expose a `size-class` attribute/CSS state (`compact`/`regular`). |
| Avoid custom window UI; fake frames feel broken. | [HIG windows](https://developer.apple.com/design/human-interface-guidelines/windows) | See section 4: the OS owns real window chrome. |
| Respect safe areas; floating bars sit over content, content extends beneath. | [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout), [sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) | Support `env(safe-area-inset-*)` and a "background extension" (mirror/stretch content under a sidebar). |

## 2. Navigation and search

### 2.1 Toolbar / navigation bar
[HIG toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars)

- **What**: horizontal bar at top (or bottom) of a view/window with title, navigation controls (Back, sidebar toggle), actions, optional search, More menu. On iOS the navigation-specific toolbar = navigation bar. Distinct from a tab bar, which only navigates between top-level areas.
- **Anatomy** [HIG]: three zones.
  - Leading: back/close, sidebar toggle, title, optional document menu (Duplicate, Rename, Move, Export). Not customizable.
  - Center: common actions; customizable on iPadOS/macOS; collapses into system overflow menu when narrow.
  - Trailing: must-stay-visible items, inspector buttons, search field, More menu, primary action (Done). Visible at all widths.
- **Rules** [HIG]: max about 3 groups; symbols without borders (container supplies the capsule); one prominent (tinted) primary action, trailing; separate text-labelled buttons with fixed space; no custom backgrounds or tint (content layer informs colour); title under about 15 characters; do not title with app name; use standard Back and Close glyphs (no "Back" text); do not hand-build an overflow menu (system does it on iPadOS/macOS; library must emulate it); every toolbar item must also exist as a menu command on macOS; macOS toolbar items have no bezel; add a More menu only when needed (iOS: only the most important items in the main area); allow customization on iPadOS/macOS; consider temporarily hiding toolbars (see going-full-screen). Verified against the toolbars page: the "max three groups", "<15 characters", `.prominent` single trailing primary action, and fixed space between text-labelled buttons claims are all correct. HIG change log: "June 9, 2025: Added guidance for grouping bar items, updated guidance for using symbols, and incorporated navigation bar guidance".
- **Variants**: iOS standard/large title; iPadOS toolbar + tab bar in one row; macOS title bar integrated or below; bottom toolbar (iOS); visionOS bottom (skip).
- **Large title** [HIG]: large title collapses to standard title as content scrolls, expands back at scroll top.
- **Metrics**: HIG gives none (verified: toolbars page has no point values). Apple UIKit `UINavigationBar` / `UIToolbar` doc pages give no default heights either.
  - iOS standard nav bar content height 44: [3P Ionic iOS theme, `$toolbar-ios-min-height: 44px`](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/toolbar/toolbar.ios.vars.scss) (pre-iOS-26 look). Apple's own value for iOS 26: [unverified, needs measurement from Apple's design kit or a device].
  - Large title: 34 px / weight 700 ([3P Ionic title.ios.scss](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/title/title.ios.scss)); Framework7 v9 (its release notes say "All new iOS 26 styles") uses navbar height 76 px, large-title region 52 px, large-title font 34 px / 700 / letter-spacing -0.03em ([3P Framework7 navbar-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/navbar/navbar-vars.less), [release v9.0.0](https://github.com/framework7io/framework7/releases/tag/v9.0.0)). Whether 76 includes the status area is unknown. Treat as approximation.
  - macOS toolbar height (Tahoe) and item sizes: [unverified, needs measurement from Apple's design kit or a device]. Tauri's own config notes the macOS title bar height "is different on different OS versions" ([3P Tauri config schema](https://schema.tauri.app/config/2), `TitleBarStyle::Overlay` description), so never hardcode.
  - iOS 26 bar items sit in glass capsules grouped by function [HIG: "Group toolbar items logically by function", June 9, 2025 change log]. Capsule size/gap: [unverified, needs measurement].
- **Transitions**: push/pop with interactive edge-swipe back (iOS); title cross-fades between large and inline titles; bar items morph/fade between screens; large title collapse is scroll-linked.
- **Adaptivity**: more items overflow into More as width drops; iPad merges toolbar with tab bar row; compact iOS shows few icons.
- **Web adoption**:
  - Element: `<header>` + `role="toolbar"` on the action group (APG toolbar pattern, roving tabindex, arrow keys) [APG toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/). Title is the page `<h1>` (or `aria-label`).
  - Large-title collapse: **scroll-driven animations** (`animation-timeline: scroll()` / `view()`), no JS. Support (MDN BCD 8.1.13, 2026-12-10): Chrome/Edge 115, Firefox 159, Safari 26 ([BCD data](https://unpkg.com/@mdn/browser-compat-data/data.json), key `css.properties.animation-timeline`). Fallback: IntersectionObserver sentinel for WebKitGTK/older WKWebView (WebKitGTK status unverified, section 11).
  - Overflow: container query (Chrome 105, Firefox 110, Safari 16; [caniuse](https://caniuse.com/css-container-queries) 95.96% usage) + a measuring JS (ResizeObserver) or CSS-only priority hiding; the overflow target is a `popover` menu.
  - Page transitions: **View Transitions** same-document (Chrome 111, Firefox 144, Safari 18); cross-document via `@view-transition` (Chrome 126, Safari 18.2, Firefox 162 = current stable as of 2026-12-08), with `view-transition-name` on title and bar items ([caniuse view-transitions](https://caniuse.com/view-transitions), [cross-document](https://caniuse.com/cross-document-view-transitions)).
  - Routing: Back button calls `history.back()` / Navigation API `navigation.back()` (Chrome 102, Firefox 147, Safari 26.2; WebKitGTK enabled it in 2.52 per [highlights](https://webkitgtk.org/2026/03/18/webkitgtk-2.52-highlights.html)); fall back to a parent route when no history. Older WKWebView (macOS before the Safari 26.2 era) lacks it.
  - Desktop shell: toolbar doubles as drag region. **Correction**: Electron's current docs use unprefixed `app-region: drag` ([Electron custom title bar](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)); MDN BCD lists only `-webkit-app-region` (Chromium-only, non-standard, experimental flag) and has no `app-region` entry. Tauri uses `data-tauri-drag-region` on the element itself (not inherited by children; [Tauri window customization](https://v2.tauri.app/learn/window-customization/)); on Windows a CSS `app-region: drag` bar is also possible per that page. Interactive items must opt out (`no-drag` in Electron; in Tauri buttons keep working).
  - APG toolbar pattern re-checked: roving tabindex, Home/End optional, `aria-orientation="vertical"` when vertical ([APG toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/)).
- **Tags**: `hig-toolbar` (slots: `leading`, `title`, `center`, `trailing`), `hig-toolbar-group`, `hig-nav-bar` (toolbar preset with large-title and back, wraps `hig-toolbar`). Child controls (buttons, search field) come from the control-level package.

### 2.2 Tab bar
[HIG tab-bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)

- **What**: top-level sections navigation that preserves per-tab navigation state. Not for actions.
- **iOS** [HIG]: tab bar **floats above content** at the bottom, items rest on Liquid Glass so content peeks through. Optional **bottom accessory** (Music MiniPlayer). Option to **minimize on scroll down**: bar collapses and the accessory moves inline; exit by tapping a tab or scrolling to top. Optional **dedicated search tab** at the trailing end (see 2.7).
- **iPadOS** [HIG]: tab bar near the top; either fixed, or with a button that converts it to a sidebar (adaptive sidebar-tab style). Let people customize which tabs appear; keep default to 5 or fewer for continuity between compact and regular.
- **Rules** [HIG]: do not hide or disable tab buttons (explain empty states instead); avoid overflow ("More" tab replaces trailing tab when width is short); single-word labels; filled symbols; badge = red oval with white number or "!" for critical info only; avoid label colours similar to content colours; keep bar visible except under a modal.
- **Variants/states**: compact (icon above label) vs regular (icon and label side by side); selected, badged, minimized, with-accessory; search tab as standard tab or "button appearance".
- **Metrics**: HIG gives none for iOS/iPadOS; it says "see Apple Design Resources for tab bar icon dimensions" (kit not readable, see section 0).
  - [HIG-num] tvOS only: height 68 pt, top edge 46 pt from top (not relevant to iOS).
  - Pre-iOS-26 bar 49 pt: [unverified, needs measurement; not in any Apple page fetched]. Ionic's iOS theme uses 50 px bar, 24 px icon, 10 px label, max button width 240 px ([3P Ionic tab-bar.ios.scss](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/tab-bar/tab-bar.ios.scss), [tab-button vars](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/tab-button/tab-button.ios.vars.scss)); translucent bar `saturate(210%) blur(20px)`, background alpha .8 (pre-26 look).
  - iOS 26 floating bar: Framework7 v9 (iOS 26 styles) uses toolbar height 64 px, tab icon 28 px, label 12 px (14 px tablet), label weight 500, tab highlight `rgba(0,0,0,.1)` light / `rgba(255,255,255,.15)` dark ([3P Framework7 toolbar-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/toolbar/toolbar-vars.less)). A forum post on iPhone SE (2nd/3rd gen) reports the iOS 26 tab bar "62px" with an "83px" container, unit and scale unclear ([PRESS/FORUM Apple Developer Forums 796986](https://developer.apple.com/forums/thread/796986)). Both are weak: exact system height, inset from screen edges, corner radius and capsule shape are [unverified, needs measurement from Apple's design kit or a device]. Apple DTS advice in the forum: use `UITabBarController` and let the system size it ([forums 796299](https://developer.apple.com/forums/thread/796299)).
- **Behaviour**: selected-tab indicator is a glass lens that slides/morphs between items; tapping the selected tab pops to root or scrolls to top (convention); minimize-on-scroll animates bar height/labels.
- **Adaptivity** (verified [HIG]): iPhone: bottom floating bar, optional minimize-on-scroll with accessory moving inline (SwiftUI `TabBarMinimizeBehavior`, UIKit `UITabBarController.MinimizeBehavior`). iPadOS: bar near the **top**, fixed (`tabBarOnly`) or convertible to a sidebar (`sidebarAdaptable`); to show a sidebar without the option to convert, use a navigation split view instead. macOS: HIG has no tab-bar considerations (macOS uses sidebar/tab view); not supported on watchOS. visionOS: vertical, expands on gaze. Compact vs regular: icon above label vs side by side. Overflow: trailing tab becomes More (iOS/iPadOS). Correction: iPadOS customization default "five or fewer" is conditional on letting people choose their own tabs.
- **Web adoption**:
  - Element/ARIA: APG tabs pattern (`role=tablist/tab/tabpanel`; selected = `aria-selected`, optional Home/End, `tabindex=0` on the panel when it has no focusable content; [APG tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)) fits a section switcher with panels; if tabs are route links, use `<nav>` with `<a aria-current="page">` instead (decide per use; see Open questions).
  - Keep each panel's state alive: render all panels, toggle `hidden`/`inert`, or keep per-tab history stacks in the router.
  - Minimize on scroll: scroll-driven animation or `scroll` event with direction detection; container queries for compact/regular layout.
  - Glass: `backdrop-filter` blur + saturate + specular highlight layers. Unprefixed `backdrop-filter`: Chrome 76, Edge 79, Firefox 103, Safari 18 (BCD); caniuse counts `-webkit-` from Safari 9, 97.21% usage ([caniuse](https://caniuse.com/css-backdrop-filter)). Lens effect via SVG displacement in `backdrop-filter: url(#f)` is Chromium-focused: no source found confirming Safari/Firefox support, so [unverified, test in WKWebView/Firefox].
  - Search tab: a tab whose panel hosts `hig-search-field`; button-appearance variant is a separate trailing button that focuses the field.
- **Tags**: `hig-tab-bar` (attrs `size-class`, `minimize-on-scroll`, `adaptive` = tabs/sidebar), `hig-tab-bar-item` (slots `icon`, default label, `badge`), slot `accessory`.

### 2.3 Sidebar
[HIG sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars)

- **What**: leading-side navigation across areas or top-level collections (folders, playlists). Floats in the glass layer on iOS/iPadOS/macOS; content extends beneath via **background extension effect** (mirrored edge content) or by horizontal scrolling content.
- **Rules** [HIG]: customizable contents when possible; max two levels of hierarchy (deeper: use a 3-column split view); disclosure groups for large content; symbols (SF Symbols) per row; icon colours follow the system accent (macOS users change it) unless a fixed colour has meaning (Mail VIP yellow); allow hiding (iPadOS edge swipe, macOS toggle button + View menu commands) but do not hide by default; macOS may auto-collapse when window narrows; do not put critical items at the bottom (windows get moved off-screen).
- **macOS** [HIG]: row height, text and glyph size depend on sidebar size small/medium/large, which the user sets in General settings. The library should read a `--hig-sidebar-size` token and ship all three.
- **iOS/iPadOS** [HIG]: sidebar-adaptable tab view starts as sidebar or tab bar, button to switch; sidebar-only = primary pane of a split view. Prefer tab bar first.
- **Metrics**: none in HIG. AppKit `NSSplitViewItem.minimumThickness` documentation says the default means the item "doesn't enforce a minimum size" (layout constraints may still impose one), so there is no documented sidebar minimum ([APPLE-DOC](https://developer.apple.com/tutorials/data/documentation/appkit/nssplitviewitem/minimumthickness.json)).
  - macOS default width, min width, row heights per size (small/medium/large), Tahoe floating-panel corner radius and inset: [unverified, needs measurement from Apple's design kit or a device]. (Earlier values "200-260 / 180 / 28-36 pt" had no source and were removed.) Press: Tahoe window corner radius is 26 pt ([PRESS Macworld](https://www.macworld.com/article/3296283/macos-tahoes-enormous-window-corner-radii-make-so-much-sense-now.html)); it varies with toolbar and sidebar ([PRESS Michael Tsai](https://mjtsai.com/blog/2025/10/16/tahoe-window-corners)); it was changed to 20 pt in macOS 27 per the same Macworld article.
  - iPad sidebar width ("about 320 pt" earlier): [unverified]. Third-party approximations: Ionic split-pane side min 270 px, max 28% ([3P](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/split-pane/split-pane.vars.scss)); Framework7 v9 side panel 288 px, collapsed 58 px, floating panel radius 32 px ([3P panel-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/panel/panel-vars.less); a side panel, not an exact sidebar).
- **API facts** [HIG]: SwiftUI `sidebarAdaptable` tab view, `NavigationSplitView`, UIKit `UISplitViewController`, `UICollectionLayoutListConfiguration.Appearance.sidebar` when not using SwiftUI, AppKit `NSSplitViewController`.
- **Behaviour**: collapse/expand animates width and shifts content; selection highlight is a rounded rect (accent or tinted); search field may sit at top to filter.
- **Web adoption**: `<nav aria-label>` containing a list; tree semantics only if expandable (APG treeview or disclosure-based nested lists; prefer nested `<details>` or buttons with `aria-expanded`). Resizable via pointer-drag handle on the divider (`role="separator"` with `aria-valuenow` and keyboard arrows, APG window splitter). Collapse driven by container query or explicit attr. Persist width/collapsed in `localStorage`. Mobile: render as off-canvas `<dialog>`/popover or switch to tab bar.
- **Tags**: `hig-sidebar` (attrs `collapsed`, `size`, `resizable`), `hig-sidebar-section`, `hig-sidebar-item` (slots `icon`, label, `badge`), inside `hig-split-view`.

### 2.4 Split view
[HIG split-views](https://developer.apple.com/design/human-interface-guidelines/split-views)

- **What**: 2 or 3 adjacent panes (primary list/sidebar, secondary content list, tertiary detail). Selection in a pane drives the next. Also used for supplementary panes (Keynote navigator/notes/inspector).
- **Rules** [HIG]: persistent selection highlight in each pane leading to the detail; drag and drop between panes; macOS panes can be split vertically/horizontally/both; set sensible min/max pane sizes so the divider stays visible; allow hiding panes with multiple ways to reveal (toolbar button, menu command, shortcut); prefer the **thin divider**.
- **Metrics**: [HIG-num] thin divider = 1 pt (`NSSplitView.DividerStyle`; AppKit `dividerThickness` can be overridden by subclassing, [APPLE-DOC](https://developer.apple.com/tutorials/data/documentation/appkit/nssplitview/dividerthickness.json)). tvOS: primary 1/3, secondary 2/3 (or 1/2); not relevant. Pane widths: [unverified, needs measurement].
- **Adaptivity**: [HIG] iPhone/compact: "prefer using a split view in a regular, not a compact, environment". The "collapse to a navigation stack" behaviour is not in the HIG but in the SwiftUI docs: on iPhone/Apple Watch/narrow sizes (e.g. iPad Slide Over) a `NavigationSplitView` "collapses all of its columns into a stack" and shows the last column with useful content ([APPLE-DOC NavigationSplitView](https://developer.apple.com/tutorials/data/documentation/swiftui/navigationsplitview.json)). iPad [HIG]: 2 columns (Mail) or 3 (Keynote); handle narrow, compact and intermediate window widths and keep all panes reachable. macOS [HIG]: panes vertical/horizontal/both; dividers draggable.
- **Web adoption**: CSS grid with named areas + container queries; resizer = APG [window splitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/) (`role=separator`, focusable, `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, arrow keys; Home/End are marked optional; APG itself notes the pattern is awaiting a functional ARIA 1.1 example, issue 129); compact mode swaps to a stack where selecting an item pushes the detail (View Transition + history entry per push so Back works). `hidden`+`inert` for collapsed panes.
- **Tags**: `hig-split-view` (attr `columns` 2|3, `collapse-to-stack` breakpoint), `hig-split-pane` (slots `sidebar|content|detail`, attrs `min`, `max`, `collapsible`).

### 2.5 Tab view (mac-style, in-window)
[HIG tab-views](https://developer.apple.com/design/human-interface-guidelines/tab-views)

- **What**: mutually exclusive panes switched by a tabbed control at the top edge of the content area. macOS only; on iOS/iPadOS use a tab bar or segmented control instead. Not the same as the Tab bar.
- **Rules** [HIG]: closely related content only; controls affect only their own pane; noun labels, title case; avoid a pop-up button as the switcher; max six tabs; control may be hidden (programmatic switching) with borderless/bezeled/lined content area; inset with window-body margin.
- **Verified** [HIG tab-views]: macOS only (not iOS/iPadOS/tvOS/visionOS; iOS/iPadOS: "consider a segmented control"; watchOS shows tab views as page controls). Hidden control allows borderless, bezeled or lined content area; inset with window-body margin; "avoid more than six tabs"; labels are nouns, title case.
- **Web**: APG tabs. Maps to a segmented-style `role=tablist`. Tag `hig-tab-view` + `hig-tab`/`hig-tab-panel` (could share an implementation with `hig-tab-bar` panel logic; see Open questions). Low priority.

### 2.6 Path control
[HIG path-controls](https://developer.apple.com/design/human-interface-guidelines/path-controls)

- **What**: shows a file-system path of selected file/folder; the HIG says "two styles of path control" (names are in the page artwork; "standard breadcrumb-like and pop-up" comes from AppKit `NSPathControl` and is not stated in the HIG text, [unverified]). macOS only (Finder: View > Show Path Bar). Place in window body, not in toolbar or status bar [HIG].
- **Web**: `<nav aria-label="Path"><ol>` with `aria-current`; pop-up style via popover menu. Low value outside file-manager apps. Tag `hig-path-control`. P2.

### 2.7 Search field in bars, scope bars, tokens
[HIG search-fields](https://developer.apple.com/design/human-interface-guidelines/search-fields), [searching](https://developer.apple.com/design/human-interface-guidelines/searching). The field itself is a control (other researcher); this entry covers placement and container behaviour.

- **Placements** [HIG]:
  - iOS: (a) search tab in tab bar (standard tab = landing page with suggestions; button appearance = taps straight to focused field + keyboard, returns to previous tab on exit); (b) bottom toolbar (expanded field or button that animates into a field above the keyboard; preferred if space); (c) top toolbar button that expands (use when bottom content must stay visible); (d) inline field above a list, pinned on scroll.
  - iPadOS/macOS: trailing side of toolbar (default for split views); top of sidebar (filters nav/sections, Settings-style); as dedicated sidebar/tab item (Music, TV) for rich discovery; focus field on arrival unless iPad has only software keyboard.
- **Rules** [HIG]: placeholder states scope; search-as-you-type; suggestions and recents (privacy: allow clearing); scope bar filters among defined categories, default broad; tokens = editable chips that filter.
- **Verified** [HIG search-fields, searching]: all placements above confirmed (iOS tab / bottom or top toolbar / inline; iPadOS+macOS trailing toolbar, top of sidebar, dedicated sidebar/tab item; unfocused on iPad with only a virtual keyboard). Also: compact iPad windows put search above the content-list column; searching page says "single clearly identified location", show scope, take privacy of history into account, prefer system open/save views, make content Spotlight-searchable.
- **Web**: `<search>` landmark element (Chrome 118, Firefox 118, Safari 17; BCD `html.elements.search`) wrapping `<input type="search">`; results as `role=listbox` with `aria-activedescendant` (APG combobox) when suggestions are shown. Toolbar expand/collapse: animate width with View Transitions or CSS transitions on `inline-size`. Scope bar is a segmented control (control-level); tokens are an input group.
- **Tags**: `hig-search-field` is control-level; this library adds `hig-search-bar` (toolbar-slot wrapper with expand/collapse and scope-bar slot) and `hig-token-field` (P2).

### 2.8 Page control
[HIG page-controls](https://developer.apple.com/design/human-interface-guidelines/page-controls)

- **What**: row of dots for an ordered flat list of pages. Not for hierarchical navigation. Center it at bottom; about 10 dots max; not in macOS.
- **Behaviour** [HIG]: current dot highlighted; dots shrink at the edges when overflowing; tap on leading/trailing side of current indicator = prev/next (animated); scrubbing = drag across; do not animate on scrub; pointer on iPadOS can target a dot. Backgrounds: automatic (only while interacting), prominent (always), minimal (never; then no scrubbing). Custom indicator images allowed (max two kinds, no colour).
- **Do not** show a scroll indicator on the same axis as a visible page control [HIG scroll-views].
- **Web**: pairs with scroll-snap carousel. Use CSS `scroll-snap-type` (Chrome 69, Edge 79, Firefox 99 in BCD / 68 in caniuse, Safari 11; [caniuse css-snappoints](https://caniuse.com/css-snappoints) 97.32%); `scroll-snap-stop` Chrome 75, Firefox 103, Safari 15. Chrome's `::scroll-marker` / `::scroll-marker-group` (CSS carousels) is Chromium-only (Chrome/Edge 135, no Firefox or Safari support; BCD flags it experimental) so it cannot be the baseline. HIG additions: dots are always equidistant and clipped when too many; page control not supported in macOS; visionOS shows but does not accept input. ARIA: `role=tablist` of tiny tabs, or a group with `aria-label="Page 2 of 5"` and prev/next buttons. Tag `hig-page-control` (attrs `count`, `current`, `background`). P1 (onboarding, galleries).

## 3. Presentation

### 3.1 Sheet
[HIG sheets](https://developer.apple.com/design/human-interface-guidelines/sheets)

- **What**: scoped task tied to current context (attach file, choose location). iOS/iPadOS: modal or **nonmodal**. macOS/others: always modal.
- **Buttons** [HIG]: Cancel/Close (dismiss, no save, leading edge on iOS), Done (trailing), Back (multi-step). Never all three together; Done must be paired with Cancel or Back.
- **Detents** [HIG]: system defines `large` (fully expanded) and `medium` ("about half of the fully expanded height"); custom heights allowed. **Discrepancy**: UIKit docs describe medium as "approximately half the height of the screen, and is inactive in compact height" ([APPLE-DOC UISheetPresentationController.Detent.medium()](https://developer.apple.com/tutorials/data/documentation/uikit/uisheetpresentationcontroller/detent/medium().json), SwiftUI [`PresentationDetent.medium`](https://developer.apple.com/tutorials/data/documentation/swiftui/presentationdetent/medium.json) says the same). Use the API wording for implementation; exact ratio at runtime [unverified, measure]. A custom detent value is a height inside the sheet's safe area (Apple DTS, [forums 796975](https://developer.apple.com/forums/thread/796975): a fixed 400 custom detent measured 400 on Face ID vs 366 on a Touch ID iPhone SE in iOS 26 beta 5). Default supports large. Medium helps progressive disclosure (share sheet); compose sheets (Mail, Messages) are large-only. **Grabber**: small indicator at the top; drag to resize, tap cycles detents, VoiceOver-accessible; include in any resizable sheet. Scrolling content can expand the sheet.
- **Dismiss** [HIG]: vertical swipe down; if unsaved changes, confirm with an **action sheet**. One sheet at a time (close first before opening next).
- **iPadOS**: prefer page or form presentation styles: centered over dimmed background at a default size.
- **macOS** [HIG]: card with rounded corners floating on the parent window; parent dimmed, but user must still be able to bring other app windows forward; sensible default size, optionally resizable; use a panel instead if repeated input/observe loops.
- **Metrics**: none in HIG. `UISheetPresentationController.preferredCornerRadius` default is `nil` (system chooses; [APPLE-DOC](https://developer.apple.com/tutorials/data/documentation/uikit/uisheetpresentationcontroller/preferredcornerradius-3mb5.json)), so Apple publishes no radius.
  - iOS 26 radius: [unverified, needs measurement from Apple's design kit or a device]. Third-party approximations: Ionic card modal 10 px (pre-26, [3P modal.ios.vars.scss](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/modal/modal.ios.vars.scss)); Framework7 v9 sheet radius 32 px, default sheet height 260 px ([3P sheet-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/sheet/sheet-vars.less)).
  - The qualitative claim "iOS 26 partial-height sheets are inset from the sides with a glass background and tuck into the display corners" is from WWDC25 material surfaced via search (not re-read here): [unverified against the transcript; the HIG sheets page does not state it]. Concentric corners: HIG toolbars page says custom radii must be concentric.
  - iPad form sheet about 540 pt and page sheet about 640 pt: [unverified, needs measurement]. HIG only says page/form sheets "use a default size" centred on a dimmed background.
  - Grabber size: [unverified] (a community page lists 36x5 pt, a single non-Apple source; not used).
- **Transitions/gestures**: presented sheet slides up with spring; parent scales back/dims; interactive drag-to-dismiss tracks finger and rubber-bands; detent snapping with velocity.
- **Adaptivity**: compact width: bottom sheet with detents. Regular width: centered form/page sheet. Popover content becomes a sheet in compact width.
- **Web adoption**:
  - `<dialog>` with `showModal()` gives top layer, inert background, Esc, `::backdrop` (Chrome 37, Edge 79, Firefox 98, Safari 15.4; [caniuse dialog](https://caniuse.com/dialog) 97.24%). `closedby="any"` (light dismiss): Chrome/Edge 134, Firefox 141, **Safari 27.3 which is still beta on 2026-12-13** (current Safari is 27.2), WebKitGTK 2.54 ([highlights](https://webkitgtk.org/2026/09/16/webkitgtk-2.54-highlights.html)); so WKWebView on shipped macOS lacks it: needs a JS fallback (outside-click handler + `cancel` event). `dialog.requestClose()`: Chrome 134, Firefox 139, Safari 18.4. Nonmodal sheet = `dialog.show()` or `popover="manual"`. BCD source for all: [data.json v8.1.13](https://unpkg.com/@mdn/browser-compat-data/data.json).
  - Detents + drag: pointer events driving `transform`/`block-size` with velocity-based snap; alternative CSS scroll-snap inside the sheet (scroll container with snap points) gives native-feeling momentum; choose one (prototype needed). `overscroll-behavior: contain` to stop scroll chaining: Chrome 65, Firefox 59, Safari 16 in caniuse ([caniuse](https://caniuse.com/css-overscroll-behavior), 96.99%); BCD marks Safari 16 as partial ("no effect on scroll containers that have no scrollable overflow") and counts full Chrome support only from 144 / Firefox from 150, so a sheet whose content does not overflow may still chain scroll to the page: test it.
  - Open/close animation: `@starting-style` (Chrome 117, Firefox 129, Safari 17.5) + `transition-behavior: allow-discrete` (Chrome 117, Safari 17.4, Firefox 129 marked partial in BCD) for `display`/`overlay`, or View Transitions.
  - Focus: restore to invoker on close (native in `<dialog>`); heading as `aria-labelledby`.
  - Dismissal guard: `cancel` event `preventDefault()` then show action sheet.
  - Provide an accessible non-drag path (grabber button cycles detents; keyboard).
- **Tags**: `hig-sheet` (attrs `open`, `modal`, `detents`, `detent`, `grabber`, `dismissible`, `presentation=auto|bottom|form|page`), slots `title`, `leading` (Cancel), `trailing` (Done), default body; events `hig-detent-change`, `hig-before-dismiss`. Build on native `<dialog>`.

### 3.2 Alert
[HIG alerts](https://developer.apple.com/design/human-interface-guidelines/alerts)

- **What**: modal, critical, ideally actionable info. Use sparingly; not for pure info, not for common undoable actions, not at app start.
- **Anatomy** [HIG]: title, optional message, up to **three buttons**; optional text field (iOS/iPadOS/macOS/visionOS); macOS adds icon (app icon default), accessory view, suppression checkbox, Help button.
- **Button rules** [HIG]: most-likely/default on trailing side of a row or top of a stack; Cancel leading/bottom and always titled "Cancel"; destructive style only for unintended destructive buttons; avoid "OK" except informational; Esc and Cmd-. dismiss on keyboards; if no safe default, make no button default.
- **Metrics**: [HIG-num] only visionOS accessory view max 154 pt tall, 16 pt corner radius. iOS 26 alert width/radius/button height: [unverified, needs measurement from Apple's design kit or a device]. Approximations: Ionic iOS alert max-width 270 px, radius 13 px, input radius 7 px, button min-width 50% ([3P alert.ios.vars.scss](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/alert/alert.ios.vars.scss), pre-26); Framework7 v9 dialog width 270 px, radius 32 px, button height 44 px, input height 40 px ([3P dialog-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/dialog/dialog-vars.less)). The 270 matches between two independent libraries (weak corroboration, still not Apple). Also [HIG]: avoid an alert that scrolls; titles at most two lines.
- **Web**: `<dialog role="alertdialog">` + `showModal()`; APG alertdialog defers keyboard behaviour to the modal-dialog pattern, which says focus is initially on the first focusable element and, for irreversible actions, "it may be advisable to set focus on the least destructive action"; Esc closes ([APG alertdialog](https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/), [APG dialog-modal](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)). Correction: not "must". Stack buttons vertically when more than 2 or text is long (container query). Tag `hig-alert` (attrs `heading`, `message`, `open`; slot for buttons using control-level button with `role=default|cancel|destructive`) plus an imperative helper `higAlert({...}): Promise`.

### 3.3 Action sheet (confirmation dialog)
[HIG action-sheets](https://developer.apple.com/design/human-interface-guidelines/action-sheets)

- **What**: modal choices tied to an action the user just started (e.g. cancel an email: Delete draft / Save draft). Use instead of an alert for choices, and instead of a menu when choices follow an action rather than a user-requested reveal.
- **Rules** [HIG]: one-line title, message only if needed; destructive choice at the top and prominent; Cancel at the bottom (watchOS: upper-left); avoid scrolling; use an action sheet, not a menu, for choices tied to an action. Platforms [HIG]: SwiftUI `confirmationDialog` works on all platforms (Cancel included by default); UIKit `UIAlertController.Style.actionSheet` on iOS, iPadOS, tvOS; not supported in visionOS. **Not in the HIG**: "on iPad/Mac renders as a popover anchored to the source, on iPhone as a bottom sheet" is platform behaviour [unverified; the fetched UIAlertController and HIG pages do not state it. Verify in SwiftUI `confirmationDialog` docs or a simulator].
- **Metrics**: HIG none; Ionic iOS action sheet radius 13 px, button min height 56 px, group margin 10 px ([3P](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/action-sheet/action-sheet.ios.vars.scss), pre-26); Framework7 v9 button height 56 px, group margin 8 px, radius 32 px, label 13 px ([3P actions-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/actions/actions-vars.less)). Apple values [unverified].
- **Web**: `hig-action-sheet` = bottom stacked buttons in compact container, anchored popover in regular (anchor positioning). Same underlying `<dialog>`/popover as alert and sheet. Tag `hig-action-sheet`.

### 3.4 Popover
[HIG popovers](https://developer.apple.com/design/human-interface-guidelines/popovers)

- **What**: transient view anchored to a control; small amount of info/function.
- **Rules** [HIG]: arrow points at source and does not cover it; one at a time, never cascaded; nothing on top except an alert; closes on outside tap or on selection, stays open on multi-select; always save work on auto-close of nonmodal popover; animate size changes; allow switching between popovers with one click; no warnings in popovers; **iOS/iPadOS: avoid popovers in compact width; HIG says use "a full-screen modal view like a sheet" instead**; macOS: popover can be **detachable** into a panel, with minimal appearance change; avoid the word "popover" in help text; "consider using popovers when you want more room" (sidebars and panels are large).
- **Metrics**: HIG none ("big enough to display its contents and point to the place it came from"). Arrow size and width: [unverified, needs measurement]. Approximations: Ionic iOS popover width 200 px, radius 10 px, arrow box 20x10 px with a 14 px rotated square, desktop shadow `0 4px 16px rgba(0,0,0,.12)` ([3P popover.ios.scss](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/popover/popover.ios.scss), pre-26); Framework7 v9 width 260 px, radius 32 px ([3P popover-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/popover/popover-vars.less)).
- **Web**: HTML `popover` attribute (`auto` = light dismiss, closes others; Chrome/Edge 114, Firefox 125, Safari 17; BCD `html.global_attributes.popover`) + **CSS anchor positioning**: `anchor-name`, `position-area`, `position-try-fallbacks`, `anchor()`: Chrome/Edge 125-129, **Firefox 147, Safari 26**; `position-anchor` is listed as fully standard-compliant from Chrome 151 / Firefox 151 / Safari 27 (earlier versions had initial-value deviations); caniuse marks it Chrome/Firefox partial, Safari 27 full, "wd", 5.55% full + 82.4% partial usage ([caniuse](https://caniuse.com/css-anchor-positioning)). `popover="hint"` (Chrome 151, Firefox 153, Safari 27.3 beta). **Correction**: `interestfor` (hover/focus invokers) is Chromium-only (Chrome/Edge 142), flagged experimental and not standards-track in BCD: do not rely on it; use `popovertarget` plus pointer/focus JS for hover cards. Arrow: pseudo-element placed from the anchor position (needs JS or `anchor()` math; verify). Compact fallback: container query toggles `hig-popover` to sheet presentation (shared logic with `hig-sheet`). Detach = open a `hig-panel`.
- **Tag**: `hig-popover` (attrs `anchor`, `placement`, `modal`, `arrow`, `compact-as=sheet`).

### 3.5 Panel (macOS) and inspector
[HIG panels](https://developer.apple.com/design/human-interface-guidelines/panels), [split-views](https://developer.apple.com/design/human-interface-guidelines/split-views)

- **What**: floating auxiliary window with controls/info for the active selection (Fonts, Colors, Inspector). Has a title bar, hides when app inactive, comes forward with the app, not listed in Window menu. HUD style = dark translucent, only for media-oriented apps, when a standard panel would hide essential content, or when no controls are needed; keep it small, use colour sparingly, keep one panel style across modes. Prefer simple adjustment controls (sliders, steppers). macOS only (not iOS, iPadOS, tvOS, visionOS, watchOS); on other platforms the HIG says "consider using a modal view" (a nonmodal sheet on iOS/iPadOS comes from the Sheets page, not Panels). Avoid a minimize button on a panel; panels are titled with a noun ("Fonts", "Colors", "Inspector").
- **Inspector** [HIG]: details of the current selection, updates when selection changes (an Info window with fixed content is a regular window). Often shown as a trailing split-view pane instead of a floating panel; opens from a trailing toolbar button.
- **OS-owned**: real panel windows (OS-level, always-on-top, hide on app deactivate) can only be made in Electron/Tauri via secondary native windows. In a pure web page it is an in-page floating draggable region.
- **Web**: in-page = `<dialog show()>`/`popover=manual` with drag (title bar) and resize; inspector = right `hig-split-pane` (preferred, covers 90% of use). Tags `hig-panel` (P2), `hig-inspector` (= trailing pane preset, P1).

### 3.6 Window
[HIG windows](https://developer.apple.com/design/human-interface-guidelines/windows)

- **What**: primary window (main navigation and content) and auxiliary window (single task, no navigation to other areas). iPadOS: full screen or windowed (resizable, window controls at leading edge of toolbar, so inset toolbar buttons); macOS: frame (title bar, controls, toolbar) + body; states main / key / inactive with distinct looks (inactive: grey controls, no vibrancy/colour pull-through, appears farther away).
- **Rules** [HIG]: open new windows only when meaningful; offer "open in new window"; never fake window frames/controls; call it "window". Verified extras: windows are not supported on iOS/tvOS/watchOS; iPadOS has two modes (full screen, windowed) chosen in Multitasking & Gestures settings and windowed controls must not overlap leading toolbar buttons; macOS windows have a frame (window controls, toolbar) and a body, and in rare cases a **bottom bar** (Finder's status bar) which must not hold critical info because windows get moved off-screen; custom windows must replicate main/key/inactive appearances.
- **Web/desktop**: the OS owns the frame (see section 4). The library provides `hig-window` only as a **page-level layout shell** for browser demos/docs, plus window-state attributes (`active`/`inactive`) driven by `window` focus/blur so content dims like macOS inactive windows. Do not render fake traffic lights in production shells.
- **Tag**: `hig-app-shell` (see recipes), state hook `--hig-window-active`.

### 3.7 Scroll view
[HIG scroll-views](https://developer.apple.com/design/human-interface-guidelines/scroll-views)

- **What**: container with no own appearance except scroll indicator; supports elastic behaviour, page-by-page scrolling, auto-scroll to reveal selection, and the **scroll edge effect** for bars.
- **Rules** [HIG]: native scrolling and keyboard support; hint scrollability by clipping content at edges; no nested same-axis scroll views; scroll edge effect only behind floating UI, automatic style by default, one per view; macOS "scroll bar" has small/mini variants for panels.
- **Web**: native overflow scrolling (do not hijack; keep elastic/momentum from the browser). Edge effect: a sticky/overlaid gradient + blur layer using `mask-image` and `backdrop-filter`, shown when content is scrolled (`animation-timeline: scroll()` to fade in); `scrollbar-width` (Chrome 121, Firefox 64, Safari 18.2) / `scrollbar-color` (Chrome 121, Firefox 64, Safari 26.2, WebKitGTK 2.54) for slim styling ([caniuse css-scrollbar](https://caniuse.com/css-scrollbar), 88.47% full usage; macOS overlay scrollbars are OS-owned); `overscroll-behavior: contain` inside sheets (see 3.1 caveat); `scroll-padding`/`scroll-snap` for pages; `scroll-timeline` to link bars.
- **Tag**: `hig-scroll-view` (attrs `edge-effect=automatic|soft|hard|none`, `edge=top|bottom|both`, `paged`). P0 because every bar depends on it.

### 3.8 Page view
Not a distinct HIG component; "page controls" + paged scroll views [HIG page-controls](https://developer.apple.com/design/human-interface-guidelines/page-controls). Compose `hig-scroll-view paged` + `hig-page-control`. Tag `hig-page-view` as a convenience wrapper (P2).

## 4. macOS chrome: OS-owned vs. library-owned

| Item | Owner | Library should | Source |
|---|---|---|---|
| Window frame, title bar, traffic lights (close/min/zoom), resize, key/main/inactive appearance | **OS/shell** | NOT fake. Provide a drag region, safe area insets for traffic lights (Electron `titleBarStyle: 'hidden'`/`'hiddenInset'`, Tauri macOS `titleBarStyle: Overlay`; supply `--hig-titlebar-inset-leading` and `env(titlebar-area-*)`; Window Controls Overlay is Chromium-only, not a general fallback). In pure browsers show nothing. Tahoe window corner radius 26 pt (press), 20 pt in macOS 27: see 2.3. | [windows](https://developer.apple.com/design/human-interface-guidelines/windows): "avoid custom window UI" |
| Window toolbar (the content) | **Library** (inside the OS title bar area) | `hig-toolbar` in titlebar-integrated mode with drag region | [toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars) |
| Full-screen mode | OS | Call platform API; hide library bars if desired; adapt layout, do not resize window | [going-full-screen](https://developer.apple.com/design/human-interface-guidelines/going-full-screen) |
| **Menu bar** (App, File, Edit, Format, View, ..., Window, Help; Apple menu; menu-bar extras) | **OS/shell** | NOT fake in the web. Use Electron `Menu`/Tauri menu API. Library may expose an in-window "menu bar" for non-mac web only if the owner decides (Open questions). Every toolbar action must exist as a menu command. | [the-menu-bar](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar) |
| **Dock menu** and Dock icon | **OS/shell** | Out of scope. Shell API only (Electron `app.dock.setMenu`, Tauri has limited support). Mirror its commands in app menus. | [dock-menus](https://developer.apple.com/design/human-interface-guidelines/dock-menus) |
| Settings window (Cmd-,) | OS window, library content | Toolbar tab-style pane switcher (noncustomizable, always shows active pane), window title mirrors pane, restore last pane, dim minimize/zoom. Library provides `hig-settings-view` content; shell opens the window. | [settings](https://developer.apple.com/design/human-interface-guidelines/settings) |
| Sidebar (glass, inset) | Library | `hig-sidebar` | 2.3 |
| Inspector (trailing pane) | Library | `hig-split-pane` preset | 3.5 |
| Panels (Fonts, Colors) | OS window | In-page only if no native window available | 3.5 |
| System menus (context menu, pop-up) | Browser/OS or control-level menu component | Use control-level `hig-menu` | other researcher |
| Notifications, Focus, Spotlight, Quick Look | OS | Out of scope; use Web Notifications API in shell | [managing-notifications](https://developer.apple.com/design/human-interface-guidelines/managing-notifications) |
| Home indicator, status bar, Dynamic Island | OS | Only safe-area insets | [layout](https://developer.apple.com/design/human-interface-guidelines/layout) |

Traffic-light metrics: three 12 pt circles, about 8 pt gaps, about 7-8 pt from the left: [unverified, needs measurement from Apple's design kit or a device]; Tahoe insets depend on toolbar height. Prefer shell-provided values over hardcoding.

Shell facts verified 2026-12-13:
- Electron: `titleBarStyle: 'hidden'` keeps the traffic lights on macOS, `'hiddenInset'` shifts them by a fixed vertical amount, `trafficLightPosition` sets coordinates, `titleBarOverlay` restores window controls on Windows and Linux (needs a non-default `titleBarStyle`; `color` Windows+Linux, `symbolColor` Windows only; `height` integer). `env(titlebar-area-x, 0px)` / `env(titlebar-area-width, 100%)` give the safe area ([Electron custom title bar](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)). Correction: the doc's "hiddenInset" row is right for macOS only.
- Tauri: `titleBarStyle` values are macOS-only `Visible`, `Transparent`, `Overlay`; `trafficLightPosition` requires `Overlay` plus `decorations: true`; Overlay title bar height differs per macOS version; `hiddenTitle` is macOS only ([Tauri config schema](https://schema.tauri.app/config/2)). Linux behaviour for these is not documented on that page.
- Window Controls Overlay (web standard): `api.WindowControlsOverlay` and manifest `display_override: ["window-controls-overlay"]` are Chrome/Edge 105 only, flagged experimental, no Firefox or Safari (BCD). `env()` itself: Chrome 69, Firefox 65, Safari 11.1 ([caniuse css-env-function](https://caniuse.com/css-env-function)). In Electron the `titlebar-area-*` env variables are documented; WKWebView (Tauri macOS) and WebKitGTK have no WCO, so use the shell's inset values there ([unverified for WebKitGTK]).
- Tauri webview engines: WebView2 (Chromium, auto-updating), WKWebView (updates only with the OS), WebKitGTK (distro-dependent) ([Tauri webview versions](https://v2.tauri.app/reference/webview-versions/); its table is stale: Linux rows stop at WebKitGTK 2.36). Electron 45.7.0 ships Chromium 156 ([Electron releases](https://releases.electronjs.org/releases.json), 2026-12-09). WebKitGTK latest stable is 2.54.4 ([webkitgtk.org](https://webkitgtk.org/)).

## 5. Layout and organization

### 5.1 List / table
[HIG lists-and-tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables)

- **What**: rows (and columns on macOS) of data; also settings-style hierarchy of lists.
- **Styles** [HIG]: iOS/iPadOS **grouped** (headers, footers, extra space); macOS bordered with alternating row backgrounds; watchOS elliptical (skip); tvOS focused row grows and its corners round (skip). **Correction**: the HIG text does not define "plain" vs "inset grouped"; the "inset grouped = rounded cards on a secondary grouped background" description is UIKit/SwiftUI list-style knowledge, [unverified here] (SwiftUI `ListStyle`, UIKit `UICollectionLayoutListConfiguration.Appearance` are the developer references the page cites).
- **Rules** [HIG]: succinct text; middle ellipsis truncation for identifiers; column headings are nouns, no punctuation; selected row highlight persists for hierarchy navigation, only briefly flashes for option lists then shows checkmark; edit mode required to select on iOS/iPadOS; allow reorder; detail-disclosure (info) button reveals info, disclosure indicator (chevron) drills in, do not mix; avoid an alphabetical index when trailing controls exist; macOS: click header to sort, click again to reverse; resizable columns; use outline view for hierarchy.
- **Metrics**: HIG none; `UITableView.rowHeight` doc says only that the default is automatic (the table picks a height from content; [APPLE-DOC rowHeight](https://developer.apple.com/tutorials/data/documentation/uikit/uitableview/rowheight.json), [automaticDimension](https://developer.apple.com/tutorials/data/documentation/uikit/uitableview/automaticdimension.json)); no point value published.
  - Row min height 44: [3P Ionic `$item-ios-min-height: 44px`, padding 16 px horizontal / 10 px vertical, paragraph 14 px, font 16 px](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/item/item.ios.vars.scss) (pre-26). Inset list margin 16 px, radius 10 px, list-header 22 px / 700 ([3P list.ios.vars.scss](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/list/list.ios.vars.scss), [list-header](https://raw.githubusercontent.com/ionic-team/ionic-framework/main/core/src/components/list-header/list-header.ios.vars.scss)).
  - Framework7 v9 (iOS 26 styles): item min height 52 px, vertical padding 12 px, inset radius 24 px, list vertical margin 35 px, group title height 31 px, chevron 20 px, item text 17 / 15 px ([3P list-vars.less](https://raw.githubusercontent.com/framework7io/framework7/master/src/core/components/list/list-vars.less)). The 44 vs 52 gap shows the metric changed (or the libraries disagree); Apple's iOS 26 value is [unverified, needs measurement from Apple's design kit or a device].
  - Separators inset to text leading; uppercase secondary section headers (grouped) and large bold headers in iOS 26 plain lists: [unverified]. macOS source-list/table row heights (20-28 pt, default about 24 pt): [unverified, needs measurement]; `NSTableView.RowSizeStyle` doc gives the small/medium/large enum but no values ([APPLE-DOC](https://developer.apple.com/tutorials/data/documentation/appkit/nstableview/rowsizestyle-swift.enum.json)).
- **Gestures**: swipe actions (leading/trailing), full swipe triggers first action; long press context menu; drag reorder handle in edit mode; pull to refresh. Swipe actions are not documented in the Lists page; from the platform behaviour [unverified]. Always provide an accessible alternative (context menu, edit mode buttons).
- **Web**: `<ul>`/`<ol>` with `role=list` for static; `<table>` or `role=grid`/`treegrid` for multi-column (APG grid, treegrid; `aria-sort` on headers); `role=listbox` for selectable single-column pickers. Swipe actions: pointer events + `touch-action: pan-y`, CSS transforms; expose keyboard equivalent via action menu. Large lists: `content-visibility: auto` (Chrome 85, Firefox 125, Safari 18) + `contain-intrinsic-size` (Chrome 83, Firefox 107, Safari 17) or a virtualiser; `position: sticky` is universal (Chrome 56, Firefox 32, Safari 13). Section headers sticky via `position: sticky`. Reorder: HTML drag and drop or pointer-based (provide keyboard move up/down).
- **Tags**: `hig-list` (attrs `style=plain|grouped|inset-grouped|sidebar`, `selection=none|single|multiple`), `hig-list-section` (slots `header`, `footer`), `hig-list-row` (slots `leading`, default, `subtitle`, `trailing`; attrs `accessory=chevron|info|check|none`, `selected`), `hig-swipe-actions` (slot in row), `hig-table` (macOS multi-column, P1/P2).

### 5.2 Collection
[HIG collections](https://developer.apple.com/design/human-interface-guidelines/collections)

- Ordered set in a visual layout, ideal for images; use standard row/grid; use a table for text; adequate padding for focus/hover; animate insert/delete/reorder; avoid dynamic layout changes unless user-initiated. Not supported in watchOS.
- **Web**: CSS grid (`repeat(auto-fill, minmax())`), `role=grid`/`listbox` + roving focus when selectable; FLIP animations or View Transitions for reorder. Tag `hig-collection` (attrs `layout=grid|row`, `selection`). P1.

### 5.3 Box
[HIG boxes](https://developer.apple.com/design/human-interface-guidelines/boxes)

- Visible group with border or background and optional title; keep small relative to container; no nested boxes. iOS uses secondary/tertiary background colours; macOS title above the box. Web: `<fieldset><legend>` or `<section aria-labelledby>`. Tag `hig-box` (attr `title`). P1, size S.

### 5.4 Column view (browser) and outline view
[HIG column-views](https://developer.apple.com/design/human-interface-guidelines/column-views), [outline-views](https://developer.apple.com/design/human-interface-guidelines/outline-views). macOS only.

- Verified: column views and outline views are "not supported in iOS, iPadOS, tvOS, visionOS, or watchOS"; for iPadOS/visionOS hierarchies the HIG points to a split view. Boxes: add that a box title in a settings pane ends with a colon; otherwise sentence case, no end punctuation.
- Column view: Finder-style stack of columns; selecting a parent shows children in the next column; root in first column; resizable columns; preview pane for leaf. Web: composed listboxes, APG listbox + arrow right/left to move columns. Tag `hig-column-view`. P2, size L.
- Outline view: table with hierarchical first column and disclosure triangles; only first column holds hierarchy; sortable headers (primary-column sort sorts each level); resizable columns; Option-click expands all descendants; remember expansion state; single click edits name, double click opens; middle-ellipsis. Web: APG **treegrid**. Tag `hig-outline-view`. P2, size L (big accessibility surface).

### 5.5 Disclosure controls / groups
[HIG disclosure-controls](https://developer.apple.com/design/human-interface-guidelines/disclosure-controls)

- Disclosure triangle (points leading when hidden, down when shown; needs a label like "Advanced Options") and disclosure button (down when hidden, up when shown; at most one per view; near what it reveals). iOS/iPadOS/visionOS use the SwiftUI disclosure group.
- **Verified** [HIG disclosure-controls]: triangle points inward from the leading edge when hidden, down when shown; button points down hidden, up shown, max one per view. iOS/iPadOS/visionOS use SwiftUI `DisclosureGroup`.
- **Web**: `<details>`/`<summary>` (`name` for exclusive accordions: Chrome 120, Firefox 130, Safari 17.2; `::details-content`: Chrome 131, Firefox 143, Safari 18.4; **`interpolate-size` and `calc-size()` are Chromium-only (Chrome/Edge 129; Firefox none; Safari "preview" only) and flagged experimental, so height animation needs a fallback in WKWebView/WebKitGTK/Firefox** ([BCD](https://unpkg.com/@mdn/browser-compat-data/data.json))). Tags `hig-disclosure-group` (attr `open`; slot `label`), button form is a control-level variant. P1, size S.

### 5.6 Lockups
[HIG lockups](https://developer.apple.com/design/human-interface-guidelines/lockups): tvOS only (cards, caption buttons, monograms, posters; focus-expansion). **Not in scope**; do not build. Monogram (avatar) may come from control-level.

## 6. Patterns that affect component design

| Pattern | HIG rules that matter | Component implications |
|---|---|---|
| [Launching](https://developer.apple.com/design/human-interface-guidelines/launching) | Launch instantly; launch screen only on iOS, iPadOS, tvOS (not macOS/visionOS/watchOS), nearly identical to first screen, no text or branding; a splash, if any, belongs at the start of onboarding; restore previous state in detail. | Shell needs `restore-state` hooks (selected tab, sidebar selection, scroll positions, expansion state); skeleton-first rendering; avoid splash. Service-worker/app-shell caching is the web analogue. |
| [Loading](https://developer.apple.com/design/human-interface-guidelines/loading) | Show something immediately (placeholders); let people do other things; progress indicators when more than a moment; finish before people notice. | `hig-skeleton`/placeholder states on list rows and cards; hosts progress indicator (control-level); `aria-busy`. |
| [Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding) | Fast, fun, optional; teach by interaction; contextual tips beat a single flow; permission requests inside onboarding; no licence text. | Paged flow composite (`hig-page-view` + `hig-page-control` + primary button); tip popover (`hig-popover` variant "tip"). |
| [Modality](https://developer.apple.com/design/human-interface-guidelines/modality) | Modal only with clear benefit; short simple tasks; no app-in-an-app (avoid navigation hierarchy within a modal); obvious dismiss; confirm before losing data; title names the task; only one modal at a time. | Single modal manager (stack depth 1 by default; opening B closes A); `hig-sheet` always has title and dismiss; dismiss-guard API. |
| [Searching](https://developer.apple.com/design/human-interface-guidelines/searching) | Primary position if important; single search location; show scope; suggestions/recents; privacy of history. | See 2.7; search tab, toolbar and sidebar placements. |
| [Settings](https://developer.apple.com/design/human-interface-guidelines/settings) | Good defaults; few settings; Cmd-, on Mac (Esc in games); task-specific options live in context; do not duplicate system settings. macOS: Settings item in the App menu (not a toolbar button), noncustomizable toolbar of panes that always marks the active pane, dim minimize/zoom, title follows pane (or "App Name Settings"), restore last pane. No custom settings area on watchOS. | `hig-settings-view` recipe (grouped lists on iOS; toolbar-tabs pane switcher on macOS). The HIG does not prescribe "inset grouped"; that is a design choice [unverified]. |
| [Drag and drop](https://developer.apple.com/design/human-interface-guidelines/drag-and-drop) | Support throughout; always offer an alternative; show drag image after about 3 pt of movement, translucent; show valid/invalid targets; autoscroll near edges; spring-loading; undo; multi-item. | Drop-target states and insertion indicators in lists/collections/split panes; HTML DnD API or pointer-based DnD; keyboard alternative; springload on tabs/sidebar rows. [HIG-num: 3 pt threshold] |
| [Entering data](https://developer.apple.com/design/human-interface-guidelines/entering-data) | Pre-fill from system; clear labels; secure fields; offer choices over typing; inline validation; macOS expansion tooltips for truncated text. | Form layouts live in inset grouped list rows (label left, control right); validation message slot in rows. |
| [Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback) | Match intrusiveness to importance; integrate status near items; alerts for critical info; confirm significant completion; explain why a command cannot run; make all feedback accessible. | Inline status in rows and toolbars; empty-state component (explains why unavailable); toasts are NOT an Apple pattern here: none of the ~55 HIG pages fetched on 2026-12-13 contains "toast" or "snackbar" (see Open questions). |
| [Managing notifications](https://developer.apple.com/design/human-interface-guidelines/managing-notifications) | Permission before sending; interruption levels (passive, active, time-sensitive, critical); in-app notification settings. | Mostly OS. Library: settings rows for notification toggles; in-app banner is out of HIG scope. |
| [Undo and redo](https://developer.apple.com/design/human-interface-guidelines/undo-and-redo) | Multiple undo; describe the action in a word or two (the system prefixes "Undo " / "Redo "); show the result; Edit menu + Cmd-Z / Shift-Cmd-Z on Mac; shake / three-finger swipe on iOS (do not redefine); undo/redo **buttons only when necessary**. | Undo manager utility with labelled stack; toolbar undo/redo buttons only for apps where gestures are not enough (correction: not a default); do not use toasts as a substitute. |
| [Going full screen](https://developer.apple.com/design/human-interface-guidelines/going-full-screen) | User chooses when to enter/exit (Enter Full Screen button, View menu item, Control-Command-F; no custom window-mode menu); do not resize window programmatically, adjust layout instead; use the system full-screen (camera housing on some Macs); do not change a game's display mode; the toolbar-hiding advice lives on the Toolbars page. | Shell attr `chrome-hidden` with tap/pointer-move to reveal; Fullscreen API hook; `:fullscreen` styles. |
| [Multitasking](https://developer.apple.com/design/human-interface-guidelines/multitasking) | Layout must adapt to any window size; pause activities when leaving; finish tasks in background; do not pause video when people look/move to another window (macOS/visionOS expectation). | Container-query-driven layout everywhere; no fixed viewport assumptions; `visibilitychange` hook for pausing. |
| [Offering help](https://developer.apple.com/design/human-interface-guidelines/offering-help) (added) | Tips: popover tip or inline tip, simple features only, short and actionable; help text describes tasks, not standard components; macOS tooltips explain the action, no name repeat, sentence case. | `hig-tip` (popover/inline) built on `hig-popover` (P2); tooltip is control-level. |
| [File management](https://developer.apple.com/design/human-interface-guidelines/file-management), [Managing accounts](https://developer.apple.com/design/human-interface-guidelines/managing-accounts), [Collaboration and sharing](https://developer.apple.com/design/human-interface-guidelines/collaboration-and-sharing) (added) | System open/save, auto-save; delay sign-in, passkeys, in-app deletion; share sheet and collaboration popover. | Mostly shell/OS or app recipes; see 0.2. |

## 7. Measurement checklist (needed before visual tokens are final)

Status 2026-12-13: **no Apple-published value exists** for any item below except those tagged [HIG-num] (thin divider 1 pt, tvOS tab bar 68/46 pt, visionOS alert accessory 154/16 pt, drag-image threshold about 3 pt, 35% clear-glass dim). Third-party approximations (Ionic = pre-iOS-26, Framework7 v9 = "iOS 26 styles") are recorded in the sections above, only as starting tokens. Best routes to real numbers, in order:
1. Apple Design Resources iOS 27 / macOS 27 Figma kits (Figma community links on the resources page; need a logged-in browser or Figma REST token, 403 headless). They are 27, not 26 (Open question 16).
2. Xcode simulator + a small SwiftUI/UIKit/AppKit probe app that logs `frame`, `layer.cornerRadius`, `safeAreaInsets`, `UISheetPresentationController` detent resolved heights; or Xcode's View Debugger / Accessibility Inspector on a real device.
3. Screenshot measurement of the simulator at 1x/3x.
Do not source from Ionic/Framework7 alone: they disagree with each other (row 44 vs 52, sheet radius 10 vs 32).

Measure on iOS 27 / iPadOS 27 / macOS 27 (simulator + real device, light and dark, with and without Reduce Transparency/Increase Contrast):

- iOS: nav bar (inline and large) height, bar item capsule size and gap, tab bar height/inset/corner/label size (compact and regular, minimized, with accessory), search tab button size, sheet corner radius (large and medium detent), medium detent height ratio, grabber size, alert width/radius/button height, action sheet radius/gaps, list row heights (single/two-line), inset grouped margins and radius, section header/footer typography and spacing, swipe action width and full-swipe threshold.
- iPadOS: sidebar width, form/page sheet sizes, popover default widths/radius, toolbar+tab bar combined row.
- macOS: toolbar height (titlebar-integrated), traffic-light offsets, sidebar widths and row heights (S/M/L), sidebar inset/corner radius, sheet width/radius, settings window toolbar, table row/header heights, outline indentation, divider thickness (HIG says 1 pt thin), scroll bar widths.
- Glass: blur radius, saturation, tint opacity, edge highlight, shadow, per-surface (tab bar, sidebar, sheet, popover, alert), plus fallback when `backdrop-filter` unsupported or "Reduce Transparency".
- Motion (cross-link `02-motion.md`): sheet spring parameters, push/pop duration, tab-bar minimize timing, large-title collapse curve.

## 8. Summary table

Tiers: P0 = core, required for any app shell; P1 = next; P2 = later. Complexity: S/M/L.

| Item | Tag | Tier | Complexity | Depends on |
|---|---|---|---|---|
| Scroll view (edge effect) | `hig-scroll-view` | P0 | M | glass tokens |
| Toolbar / nav bar | `hig-toolbar`, `hig-nav-bar` | P0 | L | scroll view, button, glass tokens |
| Tab bar (floating, minimize, search tab) | `hig-tab-bar` | P0 | L | scroll view, glass, router |
| Sidebar | `hig-sidebar` | P0 | L | list, disclosure group, split view |
| Split view | `hig-split-view` | P0 | L | container queries, router (stack mode) |
| Sheet (detents, grabber) | `hig-sheet` | P0 | L | `<dialog>`, modal manager, toolbar |
| Alert | `hig-alert` | P0 | M | `<dialog>`, button roles |
| List / list row / section | `hig-list*` | P0 | L | scroll view |
| Popover | `hig-popover` | P0 | M | popover API, anchor positioning, sheet (compact) |
| Action sheet | `hig-action-sheet` | P1 | M | alert/sheet/popover plumbing |
| Search bar wrapper (+scope bar) | `hig-search-bar` | P1 | M | toolbar, tab bar, search field (control) |
| Swipe actions | `hig-swipe-actions` | P1 | M | list row |
| Disclosure group | `hig-disclosure-group` | P1 | S | none |
| Box | `hig-box` | P1 | S | none |
| Collection (grid) | `hig-collection` | P1 | M | scroll view |
| Page control / page view | `hig-page-control`, `hig-page-view` | P1 | M | scroll view |
| Settings view | `hig-settings-view` | P1 | M | list, split view, toolbar |
| Inspector pane | `hig-inspector` | P1 | S | split view |
| Tip (popover/inline, from Offering help) | `hig-tip` | P2 | S | popover |
| Tab view (in-window) | `hig-tab-view` | P2 | S | tabs logic shared with tab bar |
| Table (multi-column) | `hig-table` | P2 | L | list, grid ARIA |
| Outline view | `hig-outline-view` | P2 | L | table, treegrid ARIA |
| Column view | `hig-column-view` | P2 | L | list |
| Panel / HUD | `hig-panel` | P2 | M | dialog/popover, drag |
| Path control | `hig-path-control` | P2 | S | popover menu |
| Token field | `hig-token-field` | P2 | M | search field |
| App shell recipes | `hig-app-shell` | P1 | M | all of above |
| Lockups | none | Skip (tvOS) | - | - |
| Menu bar, dock menu, window frame, traffic lights | none | Skip (OS/shell owned) | - | - |

## 9. Proposed composite "app shell" recipes

1. **iOS tab app** (compact iPhone)
   - `hig-app-shell` > `hig-tab-bar` (items, badge, minimize-on-scroll, optional `accessory` mini player, optional search tab) > per-tab stack: `hig-nav-bar` (large title, back) + `hig-scroll-view` (edge effect) + `hig-list inset-grouped` / `hig-collection`.
   - Overlays: `hig-sheet` (detents), `hig-alert`, `hig-action-sheet`, `hig-popover` (becomes sheet in compact).
   - Needs: router with per-tab history, View Transitions for push/pop, modal manager.

2. **Adaptive sidebar split app** (iPad and macOS, also desktop shells)
   - `hig-app-shell` > `hig-split-view columns=3` > `hig-sidebar` (sections, disclosure groups, search at top) | content `hig-list` with `hig-search-bar` in toolbar | detail pane + trailing `hig-inspector`.
   - Top: `hig-toolbar` (titlebar-integrated, drag region, sidebar toggle, title, actions, search, More).
   - Compact: collapses to a stack (or tab bar with sidebar-adaptable `hig-tab-bar adaptive`); regular iPad can switch tab bar <-> sidebar.
   - Needs: container queries, resizer, persisted layout, shell insets for traffic lights.

3. **Settings screen**
   - iOS: `hig-nav-bar` + `hig-list inset-grouped` (rows with chevron, toggles/pickers from control package, section headers/footers, search to filter) pushing sub-lists.
   - macOS: settings window with `hig-toolbar` pane switcher (non-customizable, active highlighted) + `hig-box`/form lists per pane; title follows pane; shell opens window on Cmd-,.
   - Needs: list, box, toolbar, split view (iPad sidebar-detail variant).

4. **Modal flow (sheet)**
   - `hig-sheet` (grabber, detents, title, Cancel leading / Done trailing, back for steps) > optional inner `hig-nav-bar` for 2-3 steps (not deep) > form `hig-list`; dismiss guard shows `hig-action-sheet` ("Discard changes", destructive on top, Cancel bottom); confirmation errors via `hig-alert`.
   - Regular width: form/page sheet centered with dimmed backdrop; macOS: card on parent window.
   - Needs: `<dialog>`, modal manager (one at a time), dismiss-guard event.

5. **Onboarding / carousel**
   - Full-height `hig-page-view` (scroll-snap) + `hig-page-control` + primary (prominent) button; optional skip; permission step. Then restore into recipe 1 or 2.
   - Needs: scroll view paging, page control, button.

## 10. Open questions (project owner decides)

1. **Prefix and naming**: final tag prefix (replace `hig-`), and naming style (`-bar` vs `-view`, mirror Apple names or web-friendly names).
2. **Platform fidelity target**: ship iOS-style, macOS-style, and iPadOS-style variants of each container (e.g. sidebar, sheet, toolbar), or one adaptive component per item? How is the platform selected (attribute, auto-detect UA, token set)?
3. **Browser support floor**: do we require anchor positioning, `popover`, `<dialog closedby>`, scroll-driven animations, View Transitions, `corner-shape`, and `backdrop-filter` SVG refraction, or provide fallbacks (and for which browsers: Safari, Firefox, Electron's Chromium, Tauri WebKit/WebView2/WebKitGTK)? Tauri on Linux/Windows is not WebKit-Safari.
4. **Glass fidelity**: true lens/refraction (Chromium-only, heavy) vs. blur-and-highlight approximation everywhere? Performance budget on low-end devices? Behaviour under Reduce Transparency and Increase Contrast.
5. **Fake OS chrome**: should the library offer optional faux window chrome (traffic lights, menu bar) for browser-only demos/docs, or never? HIG advises against custom window UI.
6. **Menu bar scope**: provide a web in-window menu bar for non-mac/web builds, or leave entirely to Electron/Tauri menu APIs?
7. **Router coupling**: ship a built-in minimal router/navigation stack (per-tab history, push/pop with View Transitions) or only emit events and integrate with the Navigation API / user's router? Impact on React/Vue wrappers.
8. **Tab bar semantics**: `role=tablist` (panels, in-page) vs. link navigation (`<nav>` with `aria-current`)? Or both as two modes?
9. **Sheet implementation**: JS pointer-driven detents vs. CSS scroll-snap-based; and whether detents ship in v1.
10. **Gesture-only features** (swipe actions, interactive back swipe, drag-to-dismiss): include in v1 with keyboard alternatives, or desktop-first and add touch later? Is touch-first mobile web a priority at all vs. desktop shells?
11. **Toasts and snackbars**: not in the HIG components list; do we offer them as a non-Apple extra?
12. **Out-of-scope confirmations**: lockups (tvOS), visionOS and watchOS variants, and macOS-only components (column view, outline view, path control, panels): include at all, and when?
13. **Wrapper strategy**: do React/Vue wrappers expose slots as props/children for composite shells, and are shells (`hig-app-shell`) part of core or a separate `recipes` package?
14. **State persistence**: should the library own persistence of sidebar width/collapse, expansion state, last settings pane (HIG asks apps to restore state), or only expose events?
15. **Localization and RTL**: leading/trailing semantics (logical properties) are required; confirm RTL is in scope for v1.
16. **Target OS generation (new, 2026-12-13)**: the brief says iOS 26 / macOS 26, but Apple Design Resources now ship only iOS 27 / iPadOS 27 / macOS 27 kits, and macOS 27 reportedly changed the window corner radius from 26 pt to 20 pt (press). Target 26 only, 27 only, or both with tokens per generation?
17. **Metric source of truth (new)**: allow Framework7 v9 / Ionic values as provisional tokens (clearly marked approximations, and they disagree with each other), or block visual tokens until measured from Apple's kit or a device? Who gets Figma access for the 27 kits?
18. **Safari-27.3-only features (new)**: `dialog closedby`, `popover="hint"`, `corner-shape` are in Safari 27.3 which is beta today. Require them (then older WKWebView needs polyfills) or treat as progressive enhancement?
19. **WebKitGTK support floor (new)**: latest stable is 2.54.4, but distros ship old versions (Tauri's own table stops at 2.36). Which minimum for Tauri-on-Linux, and is `interpolate-size`/anchor positioning/View Transitions required there? Their WebKitGTK status is unverified (section 11).
20. **Tooltip/tip component home (new)**: `hig-tip` (popover/inline tips from Offering help) belongs to this doc or to 05 (tooltip)?
21. **HIG "alert focus" semantics (new)**: APG says focusing the least destructive action is "may be advisable", not required. Ship it as default for destructive alerts, or leave to the app?

## 11. Verification log (2026-12-13)

Method: all HIG JSON pages re-fetched with curl and flattened to text; Apple documentation JSON, MDN BCD v8.1.13 (timestamp 2026-12-10), caniuse data (updated 2026-12-12), Electron releases, Tauri config schema, WebKitGTK news and APG pages fetched directly. Browser state used for "today": Chrome 159 stable (160 beta), Firefox 162 stable (released 2026-12-08), Safari 27.2 stable (27.3 beta), Electron 45.7.0 = Chromium 156, WebKitGTK 2.54.4 (all from BCD release data, Electron releases and webkitgtk.org).

Tally (approximate, counted by claim): about 170 behaviour/variant/platform claims confirmed; 20 corrected; 14 metric groups sourced (all third-party or press except the Apple [HIG-num] ones and API semantics); 13 metric groups still [unverified]; about 17 new items added (section 0.2 and 6); 6 new open questions (16-21).

### Completeness
| Check | Result | Source |
|---|---|---|
| components.json / category JSONs vs docs 05+06 | 8 categories, 64 pages listed; 9 fell between the docs (status-bars, ornaments, home-screen-quick-actions, image-wells, app-shortcuts, live-activities, snippets, top-shelf, watch-faces): added to 0.2 | `.../human-interface-guidelines/components.json` and `content|layout-and-organization|menus-and-actions|navigation-and-search|presentation|selection-and-input|status|system-experiences.json` |
| patterns.json | 25 pages; 13 were in section 6; 7 added (offering-help, file-management, managing-accounts, collaboration-and-sharing in section 6 and 0.2; printing, ratings-and-reviews, charting-data in 0.2); the other 5 (live-viewing-apps, playing-audio, playing-video, playing-haptics, workouts) are out of scope | `.../patterns.json` |
| Root index | 404 (HTML shell) | `.../human-interface-guidelines.json` |
| navigation-bars, inspectors | no JSON pages, as the doc said; navigation bar guidance incorporated into Toolbars (June 9, 2025) | toolbars.json |

### Content (HIG), result: confirmed unless listed under Corrected
Pages re-read: toolbars, tab-bars, sidebars, split-views, tab-views, path-controls, search-fields, searching, page-controls, sheets, alerts, action-sheets, popovers, panels, windows, scroll-views, lists-and-tables, collections, boxes, column-views, outline-views, disclosure-controls, lockups, labels, status-bars, ornaments, modality, launching, loading, onboarding, settings, drag-and-drop, entering-data, feedback, managing-notifications, undo-and-redo, going-full-screen, multitasking, materials (liquid glass layer, regular/clear, 35% dim), layout (size classes), the-menu-bar and dock-menus (existence/platform only), offering-help, file-management, managing-accounts, collaboration-and-sharing. All at `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<slug>.json`.

Corrected (20): (1) Electron drag CSS is `app-region` now; (2) `interestfor` is Chromium-only experimental; (3) APG alertdialog focus is "may be advisable"; (4) action-sheet-as-popover on iPad/Mac is not in the HIG; (5) split view on iPhone: HIG says "prefer regular"; collapse-to-stack is from SwiftUI docs; (6) medium detent: HIG half of expanded vs UIKit half of screen; (7) "inset grouped" not defined in the HIG; (8) undo/redo toolbar buttons only when necessary; (9) settings pane style not prescribed; (10) panels on other platforms: "modal view"; (11) popover in compact: full-screen modal like a sheet; (12) tab "five or fewer" applies to user-customizable tab bars; (13) path control style names not in HIG text; (14) WCO is Chromium-only, not a general fallback; (15) `interpolate-size`/`calc-size()` Chromium-only; (16) `::scroll-marker` Chromium-only; (17) launch screen platforms; (18) Electron/Tauri title bar options details; (19) unsourced sidebar/iPad numbers removed; (20) `closedby` needs Safari 27.3 (beta).
Not found in the HIG (kept only as marked implementation notes): swipe actions on the Lists page, action sheet rendered as popover, collapse-to-stack, "inset grouped", toast/snackbar patterns (none in any page).

### Metrics
| Item | Result | Source |
|---|---|---|
| Apple Design Resources readability | Page readable; kits are iOS 27 / macOS 27 on Figma (403 headless) and Sketch cloud (needs client) | https://developer.apple.com/design/resources/ |
| UIKit/AppKit/SwiftUI docs JSON (`UISheetPresentationController`, `.Detent`, `preferredCornerRadius`, `UITabBar`, `UINavigationBar`, `UITableView.rowHeight`, `NSSplitViewItem.minimumThickness`, `NSSplitView.dividerThickness`, `NSPopover`, `UIAlertController`, `UIPopoverPresentationController`, `NSTableView.RowSizeStyle`) | No default point sizes anywhere. Only semantics (detent medium description, nil default radius, no min thickness) | `https://developer.apple.com/tutorials/data/documentation/<framework>/<symbol>.json` |
| Ionic iOS theme | Sourced values (pre-26 look): toolbar 44, tab bar 50, tab icon 24, label 10, modal radius 10, popover 200 / radius 10 / arrow 20x10, alert max-width 270 / radius 13, action sheet radius 13 / button 56, item min 44 / padding 16, inset list margin 16 / radius 10, split pane 270 / 28% | https://github.com/ionic-team/ionic-framework/tree/main/core/src/components |
| Framework7 v9 ("All new iOS 26 styles", release v9.0.0) | Sourced values: navbar 76, large title 52 / 34 px, toolbar 64, tab icon 28, label 12, dialog 270 / radius 32 / button 44, popover 260 / radius 32, sheet radius 32, actions button 56 / radius 32, list item min 52 / inset radius 24, panel 288 / collapsed 58 | https://github.com/framework7io/framework7/tree/master/src/core/components, https://github.com/framework7io/framework7/releases/tag/v9.0.0 |
| Konsta UI | Not read (same author as Framework7; tree listing returned no component class files via API); not used | https://github.com/konstaui/konsta |
| Teardowns / forums / press | iOS 26 tab bar "62 px / 83 px" on iPhone SE (single post; re-read 2026-12-13: "The actual Tab Bar itself is 62px while the container that houses it is 83px", unit is px, the post compares an iPhone SE 2nd gen with an iPhone 16 Pro and does not say which device the numbers are from, so unusable as a metric; the other source values in these rows are verified in source: Ionic toolbar 44 / tab bar 50 pre-26, Framework7 navbar 76 / toolbar 64 for its iOS 26 styles; they differ because they are different generations, not a conflict); detent custom 400 vs 366 on Touch ID (iOS 26 b5); macOS Tahoe window radius 26 pt, 20 pt in macOS 27, varies by toolbar/sidebar (press, no per-type values) | https://developer.apple.com/forums/thread/796986, https://developer.apple.com/forums/thread/796975, https://www.macworld.com/article/3296283/macos-tahoes-enormous-window-corner-radii-make-so-much-sense-now.html, https://mjtsai.com/blog/2025/10/16/tahoe-window-corners |
| Searched, nothing usable | iOS 26 sheet corner radius, nav bar/tab bar default heights, macOS toolbar/sidebar corner radius; a community "LiquidGlassReference" repo gives only illustrative sample-code values; a design-skill page lists 49/83 tab bar, 34 sheet radius, 36x5 grabber (non-Apple, unverifiable, not used) | https://github.com/conorluddy/LiquidGlassReference |

### Web platform (today = 2026-12-13)
Support = first version with full unflagged support in MDN BCD 8.1.13 (https://unpkg.com/@mdn/browser-compat-data/data.json) unless marked caniuse (https://github.com/Fyrd/caniuse, data updated 2026-12-12).

| Feature | Chrome/Edge | Firefox | Safari / WKWebView | WebKitGTK | WebView2 / Electron | Notes |
|---|---|---|---|---|---|---|
| `<dialog>` + `showModal()` | 37 / 79 | 98 | 15.4 | assumed (Safari-aligned) [unverified] | yes | caniuse 97.24% |
| `dialog closedby` | 134 | 141 | **27.3 (beta)** | 2.54 per highlights | yes | see Open question 18 |
| `popover` attribute | 114 | 125 | 17 | [unverified] | yes | |
| `popover="hint"` | 151 | 153 | 27.3 beta | [unverified] | yes | |
| `interestfor` | 142 only | no | no | no | Chromium only | experimental, non-standard |
| CSS anchor positioning | 125 (area 129) | 147 | 26 (`position-anchor` full 27) | [unverified] | yes | caniuse: Chrome partial |
| View Transitions same-document | 111 | 144 | 18 | 2.46 (verified 2026-12-13: https://webkitgtk.org/2024/10/04/webkitgtk-2.46.html lists "CSS View Transitions") | yes | caniuse 93.33% |
| View Transitions cross-document (`@view-transition`) | 126 | 162 (just released) | 18.2 | 2.48 (verified 2026-12-13: https://webkitgtk.org/2025/04/08/webkitgtk-2.48.html "Cross-document view transitions") | yes | caniuse 88.36% |
| Scroll-driven animations | 115 | 159 | 26 | [unverified] | yes | |
| Container queries (size) | 105 | 110 | 16 | [unverified] | yes | caniuse 95.96% |
| Navigation API | 102 | 147 | 26.2 | 2.52 (per highlights) | yes | |
| Scroll snap | 69 / 79 | 99 (caniuse 68) | 11 | [unverified] | yes | caniuse 97.32% |
| `overscroll-behavior` | 65 caniuse, 144 BCD full | 59 / 150 | 16 partial | [unverified] | yes | BCD: no effect on non-overflowing containers |
| `scrollbar-width` / `scrollbar-color` | 121 | 64 | 18.2 / 26.2 | `scrollbar-color` 2.54 | yes | |
| `-webkit-app-region` / `app-region` | 24 / 79 (non-standard) | no | no | no | Electron only | shell feature |
| Window Controls Overlay / `env(titlebar-area-*)` | 105 | no | no | no | Chromium/Electron | experimental |
| `env()` safe-area | 69 | 65 | 11.1 | [unverified] | yes | |
| `::scroll-marker`, `::scroll-marker-group` | 135 | no | no | no | Chromium only | experimental |
| `backdrop-filter` | 76 / 79 | 103 | 18 (prefixed 9) | [unverified] | yes | |
| `@starting-style`, `transition-behavior` | 117 | 129 (partial) | 17.5 / 17.4 | [unverified] | yes | |
| `corner-shape` | 139 | preview | 27.3 beta | [unverified] | yes | |
| `field-sizing`, `light-dark()` | 123 | 152 / 120 | 26.2 / 17.5 | `field-sizing` 2.52 | yes | |
| `details name` / `::details-content` | 120 / 131 | 130 / 143 | 17.2 / 18.4 | [unverified] | yes | |
| `interpolate-size`, `calc-size()` | 129 only | no | preview | no | Chromium only | experimental |
| `<search>`, `content-visibility`, `position: sticky` | 118, 85, 56 | 118, 125, 32 | 17, 18, 13 | [unverified] | yes | |

WKWebView = system Safari engine, updated only with the OS: Tauri-on-macOS apps get only what the user's macOS ships. WebKitGTK status for anchor positioning, scroll-driven animations, popover is [unverified] (the 2.52/2.54 highlights pages list Navigation API, field-sizing, scrollbar-color, closedby, scroll anchoring, `@function`; they do not mention these). View Transitions in WebKitGTK is verified (same-document since 2.46, cross-document since 2.48; cross-check 2026-12-13 against doc 02 s3.1, sources in the table above). Latest stable WebKitGTK is 2.54.4 (2026-12-02) per https://webkitgtk.org/news.html. Best route: run a feature-test page in the target WebKitGTK build (or read WebKit's feature status at https://webkit.org/status/).

APG links re-checked (all HTTP 200 on 2026-12-13): [toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/), [tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), [treeview](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/), [windowsplitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/), [alertdialog](https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/), [dialog-modal](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/), [listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/), [grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), [treegrid](https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/), [disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/), [accordion](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/), [carousel](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/), [radio](https://www.w3.org/WAI/ARIA/apg/patterns/radio/). Content spot-checked: toolbar (roving tabindex, `aria-orientation`), tabs (`aria-selected`, panel `tabindex=0`), window splitter (`aria-valuenow/min`, Home optional, pattern awaiting issue 129), alertdialog (defers to modal dialog; least-destructive focus is advisory).

### Still to measure (current)
Everything in section 7 remains open. Highest value, no source yet: iOS 26 tab bar height/inset/radius, nav bar and large-title heights, sheet radii (large and medium) and medium-detent ratio, grabber size, alert width/radius/button height, popover arrow size, list row height and inset-grouped radius, macOS toolbar height, sidebar widths and row heights (S/M/L), macOS table row heights, traffic-light offsets, glass blur/saturation/tint per surface, WebKitGTK feature support.

