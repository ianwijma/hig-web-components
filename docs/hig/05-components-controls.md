# 05 - Components: controls

Scope: HIG "Components" control-level half (menus and actions, selection and input, status, content, disclosure). Navigation, presentation and layout containers are covered elsewhere.
Tag prefix `hig-` is a **neutral placeholder** (see Open questions).
Researched 2026-12-13 from the HIG JSON feed (`https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<slug>.json`). Independently fact-checked 2026-12-13 against the live feed, WWDC25 sessions, open-source code and MDN browser-compat-data; see section 9 "Verification log" and section 10 "Still to measure".

## 0. How to read this doc

**Evidence tags** (the old `[sec]` tag is retired; every number now carries one of these)
- **[HIG]** stated on the HIG page (Apple documented, re-fetched 2026-12-13).
- **[WWDC]** stated by Apple in a WWDC25 session (primary, but qualitative: no point values).
- **[3p-measured]** measured by a third party from a real iOS 26 control (source in section 9). Good guess, not Apple data.
- **[oss]** value read from open-source code (Ionic, Framework7, Konsta UI). Ionic values describe the pre-iOS 26 look; Framework7/Konsta are approximations of the iOS 26 look. Not Apple data.
- **[unverified]** remembered number with no source found. Do NOT turn into a token before it is measured (section 10).
- **[web]** web platform fact. Support data re-checked 2026-12-13 against MDN browser-compat-data 8.1.13 (published 2026-12-10); reference engines at that date: Chrome 159, Firefox 162, Safari 27.2.
- **[unverified, behaviour]** qualitative motion or behaviour description from memory (no source); lower risk than a pixel value but still unchecked.

**Key honesty point:** the HIG pages contain almost no numeric metrics (no heights, radii, paddings). The only hard numbers in scope are: 44x44 pt hit region as a general rule (the Accessibility page gives 44x44 default and 28x28 minimum on iOS; 60x60 visionOS), about 10 px padding in a macOS image button, segmented control 5 to 7 segments (about 5 on iPhone), radio groups 2 to 5 (more than about 5: use pop-up button), submenu depth 1 and about 5 items, context menu at most about 3 groups, toolbar at most about 3 groups and title under 15 characters, activity view custom icon centered in about 70x70 px, visionOS button sizes 28/32/44/52/64 pt and button centers at least 60 pt apart (4 pt padding for buttons of 60 pt or more), pickers minute interval must divide 60, countdown timer max 23:59, Activity ring margin at least the inter-ring distance, 4 Home Screen quick actions. The HIG typography tables also give exact text-style sizes (used in 4.1). Everything else is [3p-measured], [oss], [WWDC] (qualitative) or [unverified].

**Apple design kits (checked 2026-12-13):** the Apple Design Resources page now links only "iOS and iPadOS 27" and "macOS 27" Figma community files (plus watchOS 26 and visionOS 26); no 26 kit for iOS/macOS is linked. Figma community files return HTTP 403 without a login and the Figma REST API requires a token; the Sketch link is a JS web viewer. Only tvOS 18 and visionOS 2 Sketch kits are direct `.dmg` downloads. So no control metric below came from a kit. See section 10.

**HIG pages that changed with Liquid Glass (read their change logs)**
| Page | Latest change | Meaning |
|---|---|---|
| [Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons) | Dec 16 2025 "Updated guidance for Liquid Glass"; Jun 9 2025 styles and content | Style is a size+color+shape combo; role (normal/primary/cancel/destructive) affects look |
| [Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars) | Dec 16 2025 Liquid Glass; Jun 9 2025 grouping, symbols, navigation bar guidance merged in | Avoid custom backgrounds/tints; concentric corner radii with bar; max about 3 groups |
| [Menus](https://developer.apple.com/design/human-interface-guidelines/menus) | Jun 8 2026 menu item icons; Dec 16 2025 visionOS breakthrough effect; Jul 28 2025 icons | Icons for all items in a group, or none |
| [Virtual keyboards](https://developer.apple.com/design/human-interface-guidelines/virtual-keyboards) | Jun 9 2025 custom controls above keyboard, watchOS availability | Apply Liquid Glass to a custom accessory view |
| [Search fields](https://developer.apple.com/design/human-interface-guidelines/search-fields) | Jun 8 2026 search as a tab; Jun 9 2025 placement, tokens | Search lives in tab bar / toolbar / inline |
| Date pickers | No own page: `date-pickers.json` returns 404. Merged into [Pickers](https://developer.apple.com/design/human-interface-guidelines/pickers) | |

**Platform scope per component (from HIG "Platform considerations")**
| Component | iOS/iPadOS | macOS |
|---|---|---|
| Combo box, token field, rating indicator, image well | not supported | yes (AppKit only) |
| Digit entry view | not supported | not supported (tvOS only) |
| Activity view (share sheet) | yes (also visionOS) | not supported (macOS uses Share toolbar button/menu and share extensions) |
| Activity rings | yes, iOS and iPadOS (HealthKit; also watchOS) | not supported (also not tvOS, visionOS) |
| Pop-up / pull-down button | yes | yes (neither on tvOS/watchOS) |
| Virtual keyboard | yes (also tvOS, visionOS, watchOS when screen is large enough) | not supported |
| Gauge | yes (also visionOS, watchOS; not tvOS); macOS adds level indicator | yes |
| Disclosure triangle / disclosure button | SwiftUI `DisclosureGroup` (also visionOS) | yes (triangle and button, AppKit); not tvOS/watchOS |
| Web view | yes | yes (not tvOS/watchOS) |
| Home Screen quick actions | yes (iOS/iPadOS only) | not supported |
| Ornament | not supported | not supported (visionOS only) |
| Stepper, slider, picker, date picker, color well | yes (stepper: not watchOS/tvOS; slider: not tvOS; color well: not tvOS/watchOS) | yes |

Cross-cutting rules that apply to nearly every control [HIG]:
- Hit region at least 44x44 pt as a general rule for touch/pointer/eye ([Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)). The Accessibility page ([accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)) lists iOS/iPadOS default 44x44 pt and absolute minimum 28x28 pt (macOS 28 / 20). Treat 44 as the default and 28 as the floor. Visual size may be smaller if hit area is padded.
- Always have a press state; hover only exists with pointer (macOS, iPad pointer).
- Do not rely on color alone for state (toggles).
- macOS controls in window body, not in toolbar/status bar (switch, checkbox, radio, square/help/image buttons). Toolbar uses toolbar items.
- Context menus hide unavailable items; menu bar menus dim them.

**Web-wide design implications (shared by all entries)**
- Two density sets from one codebase: touch (iOS-like, `@media (pointer: coarse)`) and pointer (macOS-like, `@media (pointer: fine)`), plus `(hover: hover)` gating for hover styles. Expose as tokens (`--hig-control-height-*`), do not fork components. [web] (This is the density axis; doc 04 s1.6 says the platform skin, iOS vs macOS metric set, should be chosen by theme or attribute, not media query. Different axes, not a conflict; see README Q1.)
- Glass material is an external dependency (doc 0x materials): controls only consume `--hig-material-*` tokens. Fall back to opaque fill where `backdrop-filter` is unavailable or `prefers-reduced-transparency: reduce`. [web] `backdrop-filter` unprefixed: Chrome 76, Firefox 103, Safari 18. `prefers-reduced-transparency` is still experimental: Chrome/Edge 118, Firefox behind a flag since 113, Safari not supported (BCD 2026-12-10), so it cannot be the only fallback trigger; also honour `prefers-contrast` (Chrome 96, Firefox 101, Safari 14.1) and offer an explicit attribute/token.
- Haptics equivalent: `navigator.vibrate()` is unsupported in Safari/iOS and was removed from Firefox in 129 (Chromium only: Chrome 32+, Edge 79+); use visual spring feedback only, optional vibrate on Chromium Android. [web, MDN BCD 2026-12-10]
- Respect `prefers-reduced-motion`; spring motion comes from the shared spring tokens (dependency "springs").
- Form-associated custom elements: `static formAssociated = true`, `attachInternals()`, `setFormValue()`, `setValidity()`, `formResetCallback`, `formDisabledCallback`, `formStateRestoreCallback`. Needed for any control that submits a value. [web] Support (MDN BCD, 2026-12-10): `ElementInternals` Chrome 77, Edge 79, Firefox 93, Safari 16.4 (iOS 16.4); `setFormValue`/`setValidity`/`form`/`labels` Firefox 98; `ElementInternals.states` and `:state()` Chrome 125 (`:--foo` form from 90), Firefox 126, Safari 17.4; ARIA reflection on internals (`role`, `ariaLabel`) Chrome 81/103, Firefox 119, Safari 16.4. Not in Safari: `connectedMoveCallback` and `html_name_validity` (`name` on custom element validity). All stable on all three engines for the features this doc needs, so "ElementInternals" is a safe floor at Safari 17.4.
- Delegated focus: use `shadowRoot` with `delegatesFocus: true` for composite controls. [web] Chrome 53, Edge 79, Firefox 94, Safari 15 (BCD). Caveat to test: autofill and password managers do not see inputs inside shadow roots (not verified here).
- Anchored popups: `popover` attribute (top layer, light dismiss) plus CSS anchor positioning (`anchor-name`, `position-anchor`, `position-area`, `position-try-fallbacks`) with a JS fallback (Floating-UI style) only for older engines; invokers via `popovertarget` or `commandfor`/`command`. [web] Support (MDN BCD, 2026-12-10): `popover` Chrome 114, Firefox 125, Safari 17 (`HTMLElement.popover` property on iOS 18.3); `anchor-name`/`anchor()` Chrome 125, Firefox 147, Safari 26; `position-area` Chrome 129, Firefox 147, Safari 26; `position-try-fallbacks` Chrome 128, Firefox 147, Safari 26; `position-anchor` full (initial value `normal`) Chrome 151, Firefox 151, Safari 27 (earlier releases partial: initial value differed); `command`/`commandfor`/`CommandEvent` Chrome 135, Firefox 144, Safari 26.2. So anchor positioning is cross-engine only since Firefox 147; with a Safari 26.2 floor everything in this bullet works without JS fallback except the `position-anchor` initial-value nuance (always set `position-anchor` explicitly).

---

## 1. Menus and actions

### 1.1 Button
[HIG Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)

- **What:** triggers an action. Defined by style (size, color, shape), content (symbol, text, both) and role.
- **Use:** one or two prominent buttons per view; distinguish preferred choice by style, never by size; verb-first labels ("Add to Cart").
- **Variants:** [HIG] a button = style (size, color, shape) + content (symbol, text, both) + role; the HIG page names no individual styles ("different platforms define different styles"). The style names plain/borderless, gray, tinted, filled (prominent), glass, glass prominent come from the SwiftUI/UIKit API, not from the HIG [unverified: not re-fetched from API docs]. Shapes: [WWDC] on macOS 26 mini, small and medium controls keep a rounded-rectangle shape and large and extra large become capsules ([WWDC25 310](https://developer.apple.com/videos/play/wwdc2025/310/)); on iOS 26 "by default, the glass is in a capsule shape" ([WWDC25 284](https://developer.apple.com/videos/play/wwdc2025/284/)). visionOS shapes [HIG]: circular, capsule, rounded rectangle. Correction vs the earlier draft: macOS 26 push buttons are NOT capsule-ish at regular size.
- **Roles [HIG]:** normal, primary (accent, responds to Return, can auto-close temp views), cancel, destructive (system red; never make destructive the primary role).
- **Sizes:** SwiftUI `ControlSize` cases confirmed: mini, small, regular, large, extraLarge ([SwiftUI ControlSize JSON](https://developer.apple.com/tutorials/data/documentation/swiftui/controlsize.json), iOS 15+/macOS 10.15+; AppKit `NSControl.ControlSize` has the same five, [JSON](https://developer.apple.com/tutorials/data/documentation/appkit/nscontrol/controlsize-swift.enum.json)). [WWDC] macOS 26: extra large is new, and mini/small/medium are "slightly taller" than before; AppKit has an API to request the previous sizes; do not hard-code heights ([WWDC25 310](https://developer.apple.com/videos/play/wwdc2025/310/)). Point values: iOS button heights about 34 regular, 28 small, 48 large [oss: Framework7 `--f7-button-height` 34 / small 28 / large 48 and Konsta `h-8.5` / `h-7` / `h-12`, with fonts 15 / 14 / 17 px; approximations of the iOS look, see S2/S3]; the earlier "about 50 pt" large button is [unverified]. macOS 26 heights are [unverified] and contradicted by third parties: the earlier draft said regular 28 / small 24 / mini 20 / large 32; a PureBasic forum post lists 30 / 24 / 18 ([source](https://www.purebasic.fr/english/viewtopic.php?t=87595), forum, not Apple); a GitHub issue reports `cellSize.height == 24` on 26.7.1 without the control size ([Loka #1325](https://github.com/SimplySmirkySoftware/Loka/issues/1325)). Font: iOS Body 17 pt, macOS Body 13 pt [HIG typography tables, see 4.1]; "semibold for prominent" is [unverified]. visionOS sizes [HIG]: Mini 28, Small 32, Regular 44, Large 52, Extra large 64 pt; hit region 60x60 pt; centers at least 60 pt apart, 4 pt padding around buttons of 60 pt or more.
- **States:** default, hover (pointer), pressed, focused (keyboard ring), disabled, loading. visionOS [HIG]: idle, hover, selected, unavailable; custom hover effects not supported. iOS/iPadOS: button can show an activity indicator, swap label ("Checkout" to "Checking out...") and hide its image [HIG]. macOS: ellipsis in title when it opens more UI; flexible-height push button (same radius and padding as regular push button); spring loading [HIG].
- **macOS-only types [HIG]:** push button (standard), square/gradient button (symbol only, adjacent to a table, not in toolbar), help button (circular "?", max one per window, lower corner), image button (about 10 px padding around image, label below).
- **Motion:** press = scale down slightly plus brightness change; Liquid Glass buttons "lift" and shimmer on touch (glass interactive effect) [unverified, behaviour; see doc 02 for sourced motion]. Spring on release. visionOS buttons play a sound on interaction [HIG].
- **Platform diffs:** iOS 44 pt targets, no hover; macOS tooltips on hover (macOS and visionOS) [HIG], default button = accent fill, Return activates.
- **Web:** `<button>`; `type=submit|button|reset`; form-associated natively when light DOM `<button>` is slotted. Recommend a custom element wrapping a native `<button>` in its shadow root or being a real `<button is>`-less pattern (Safari does not support customized built-ins), so use `hig-button` with `delegatesFocus` plus internals for `type=submit` (`internals.form.requestSubmit()`). `aria-busy`/`aria-disabled` for loading. Keyboard: Space/Enter. Tag: `hig-button`, attrs `variant`, `size`, `role-kind` (avoid clashing with ARIA `role`, use `intent`), `loading`, `shape`. Group: `hig-button-group`.

### 1.2 Pop-up button
[HIG Pop-up buttons](https://developer.apple.com/design/human-interface-guidelines/pop-up-buttons)

- **What:** button showing the current selection; opens a menu of a flat list of mutually exclusive options, then updates its label.
- **Use:** space-constrained single choice. Not for actions, multi-select, or submenus (use pull-down). Provide a sensible default; add an introductory label or button label to predict options; optional "Custom" item [HIG].
- **Variants/sizes:** same control sizes as buttons [unverified: HIG gives none]; macOS shows up/down chevrons indicator, iOS shows chevron-up-down symbol [unverified]. HIG: supported on iOS, iPadOS, macOS, visionOS; not tvOS/watchOS. Within a popover or modal view (page change log: Sep 14 2022, iPadOS) prefer a pop-up button over a disclosure indicator for a small, well-defined option set [HIG]. Explanatory text may sit below the list [HIG].
- **States:** closed, open, disabled, hover, pressed; menu items show a checkmark on the selected one [unverified, behaviour].
- **Motion:** menu morphs out of the button on iOS 26 (glass morph): WWDC25 284 says "glass buttons morph into overlays for menus and popovers" [WWDC]; macOS menu aligns so the selected item sits over the button [unverified, historical].
- **Web:** closest native is `<select>`. Strategy: ship `hig-pop-up-button` that renders a styled native `<select>` by default (accessible, form participation free, mobile OS pickers), with an enhanced mode using CSS `appearance: base-select` customizable select (`::picker(select)`, `::picker-icon`, `::checkmark`, `<selectedcontent>`) where supported: Chrome/Edge 135 (`::picker-icon`/`::checkmark` 133), Safari 27 (iOS 27); Firefox no (`appearance: base-select` only behind prefs since 149, no `::picker()`) (MDN BCD 2026-12-10). So today it is Chromium + Safari 27 only: keep the plain styled `<select>` as the baseline for Firefox and Safari 26. Old `appearance: auto|none` is universal (Chrome 84, Firefox 80, Safari 15.4). `select.showPicker()`: Chrome 121, Firefox 122, Safari only behind a flag, not iOS. APG: [Select-only combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/) (`role=combobox` + `role=listbox`). Form: native select, or ElementInternals with `setFormValue`. Keyboard: Space/Enter/Alt+Down open, arrows, type-ahead, Esc. Tag: `hig-pop-up-button` with `<hig-option>` children (or accept `<option>`).

### 1.3 Pull-down button
[HIG Pull-down buttons](https://developer.apple.com/design/human-interface-guidelines/pull-down-buttons)

- **What:** button that reveals a menu of actions or items related to the button's purpose (Add, Sort, Back history, More).
- **Use:** a minimum of three items (one or two: use buttons, toggles or switches instead); do not hide primary actions; destructive items in red and confirmed (action sheet on iOS, popover on iPadOS); icons only when they add value; More (ellipsis) for secondary actions (weigh discoverability); touch and hold on a button can also reveal it (iOS 14+, e.g. Safari Tabs button); menu title only if it adds meaning [HIG]. Supported on iOS, iPadOS, macOS, visionOS; not tvOS/watchOS.
- **Variants:** with title/without; icon-only (ellipsis in circle, glass) or label with chevron [unverified]. Menu may contain toggled/checked items, submenus, groups, destructive items.
- **Motion/feedback:** same as menu; button stays highlighted while open.
- **Web:** `<button popovertarget>`/`commandfor` + `popover` + `role=menu`. APG [Menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/). `aria-haspopup="menu"`, `aria-expanded`. Keyboard (APG menu button, checked 2026-12-13): Enter, Space and Down Arrow open and focus the first item; Up Arrow opens and focuses the last item; arrows move, Home/End, type-ahead, Esc closes and returns focus to the button. Tag: `hig-pull-down-button` (or reuse `hig-menu` with a `trigger` slot; see 1.4).

### 1.4 Menu (and menu items)
[HIG Menus](https://developer.apple.com/design/human-interface-guidelines/menus)

- **What:** shared surface for pull-down, pop-up, context and submenus: list of commands, options or states.
- **Rules [HIG]:** verb-phrase labels; optional trailing keyboard shortcut (apps, not games, not context menus); icons all-or-none per group (Jun 2026 update); important items first; separators between groups (line or gap); keep short, submenu one level and about 5 items max; submenu item stays enabled; toggled items either changing label (Show Map / Hide Map) or checkmark; "Plain"-style reset item.
- **iOS/iPadOS layouts [HIG]:** Small (row of 4 icon-only items on top, then list), Medium (row of 3 icon+label), Large (default list). Used e.g. in Notes (Scan, Lock, Pin). visionOS uses small and large only.
- **Item types:** action, toggle (checkmark), radio-in-group (checkmark, one of), submenu (chevron), destructive (red), disabled (dimmed), section header, separator, inline row of icon items.
- **More rules [HIG]:** title-style capitalization; verb or verb phrase labels; drop articles; unavailable items stay visible but dimmed (menus only; context menus hide them); append an ellipsis (...) when the action needs more input; a submenu is indicated by a chevron after the label and stays enabled; prefer a submenu over indenting; use a submenu when a term repeats in more than two items; long menus are fine only for user-generated content (History, Bookmarks); menu bar menus exist on macOS and iPadOS. visionOS: menu may appear outside the window; prefer the subtle breakthrough effect; keep the menu near the content it controls.
- **Metrics:** no HIG numbers. Font: iOS Body 17 pt, macOS Body 13 pt [HIG typography]; that menus use Body is [unverified]. Row heights, radii and max widths are [unverified]; the earlier draft's iOS row 44 pt / radius 14 to 22 pt / width 250 to 300 pt and macOS row 22 to 24 pt / radius about 10 pt (macOS 26) / accent-filled hover have no source. Only pre-iOS 26 references found: Ionic popover width 200 px, radius 10 px, blur `saturate(180%) blur(20px)` at .8 alpha ([popover.ios.vars.scss](https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/popover/popover.ios.vars.scss)) and Ionic list item min-height 44 px; these are [oss, pre-26] and are not menu specs.
- **Motion:** open = scale/fade from the trigger anchor with spring (iOS 26 glass morph, [WWDC] "glass buttons morph into overlays for menus and popovers"); hover-intent submenu opening delay about 200 ms on macOS [unverified]; selection = brief highlight flash on macOS before close [unverified, behaviour].
- **Web:** APG [Menu and Menubar](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/) with roles `menu`, `menuitem`, `menuitemcheckbox`, `menuitemradio`, `group`, `separator`. Popover in top layer; anchor positioning with flip. Keyboard: roving tabindex or `aria-activedescendant`, ArrowRight opens submenu, ArrowLeft closes, typeahead, Esc. Pointer: safe-triangle for submenus. Tags: `hig-menu`, `hig-menu-item`, `hig-menu-group`, `hig-menu-separator`, `hig-menu-submenu`. `role=menu` is only for action menus, not navigation; warn in docs.

### 1.5 Context menu
[HIG Context menus](https://developer.apple.com/design/human-interface-guidelines/context-menus)

- **What:** hidden, relevance-ranked shortcuts for the touched/selected item.
- **Invocation [HIG]:** touch and hold (iOS/iPadOS), pinch and hold (visionOS), Control-click or secondary click on a Magic Trackpad (macOS and iPadOS). Supported on iOS, iPadOS, macOS, visionOS (tvOS: no additional considerations); not watchOS. Include a title only if it clarifies the effect (e.g. count of selected items); keep height below the window height; iPadOS: consider a context menu on empty space to create objects; on Mac prefer it over a panel or inspector window for frequent functions.
- **Rules [HIG]:** few items, at most about 3 groups, hide unavailable (not dim; macOS Cut/Copy/Paste exception), one-level submenus, destructive at the end in red, no keyboard shortcuts shown, always duplicate items in main UI, either context menu or edit menu per item (iOS), optional preview (iOS/iPadOS) with matching clip path; order items nearest to the invocation point.
- **Motion:** touch: item lifts, background dims and blurs, menu springs out beside a preview ([HIG] confirms the preview emerges from the content and the screen behind dims; the spring is [unverified, behaviour]). macOS: instant pop at pointer [unverified, behaviour].
- **Web:** `contextmenu` event on pointer; long-press on touch needs a custom gesture (about 500 ms, [unverified] threshold) because iOS Safari does not fire `contextmenu` at all (MDN BCD: `contextmenu` event `safari_ios: false`, WebKit bug 213953; desktop Safari 3+), and shows native callouts on links/images (suppress with `-webkit-touch-callout: none`, iOS Safari only, non-standard, no other engine) [web, checked 2026-12-13]. Also Shift+F10 and the Menu key. Render with the same `hig-menu` in a `popover` positioned at pointer coordinates (virtual anchor). Do not suppress native menu on text fields unless intended. Tag: `hig-context-menu` (wraps target + `slot=menu`, or attribute `contextmenu="id"` helper). Preview morph is P2.

### 1.6 Edit menu
[HIG Edit menus](https://developer.apple.com/design/human-interface-guidelines/edit-menus)

- **What:** Cut/Copy/Paste/Select/Look Up/Share style menu for selected content.
- **Variants [HIG]:** iOS compact horizontal bar (appears on touch and hold or double-tap) with trailing chevron to expand into a vertical menu; iPadOS compact for touch, vertical context menu for keyboard/pointer; macOS = context menu + Edit menu in the menu bar; visionOS horizontal bar (pinch and hold) or context menu. A visual indicator points at the targeted content (iOS/iPadOS); position adjustable, shape not. Not supported on tvOS/watchOS.
- **Rules [HIG]:** prefer system menu; show only relevant commands (remove or dim those that do not apply); custom commands after system ones; short verb labels; support undo/redo; distinguish Delete vs Cut; let people select and copy non-editable content text but not control labels; provide a context menu OR an edit menu per item, not both (see 1.5).
- **Web:** the browser's native selection callout cannot be restyled. A custom `hig-edit-menu` would use the Selection API + `selectionchange` + `getSelection().getRangeAt(0).getBoundingClientRect()` as virtual anchor, Clipboard API (`navigator.clipboard`, requires user gesture and permissions) and `document.execCommand` fallbacks. Risk: fights the native callout on iOS Safari. Recommend P2, opt-in only for custom editors. Tag: `hig-edit-menu`.

### 1.7 Toolbar button items
[HIG Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars) (container itself is another doc; only item styling here)

- **Rules [HIG]:** prefer borderless system symbols (the toolbar section provides the container); one primary-style action (Done/Submit) on the trailing edge, tinted; avoid custom bar backgrounds/tints (Liquid Glass supplies background effect); concentric corner radii; items group on leading/center/trailing (leading items are not customizable, trailing items stay visible at all sizes); overflow menu auto-appears (macOS, iPadOS; do not add one manually); More menu for extras; at most about 3 groups; separate adjacent text-labelled buttons with fixed space; every toolbar item must also exist as a menu bar command on macOS; use the standard Back/Close symbols, not text; large title on iOS scrolls to a standard title; toolbar customization on iPadOS/macOS. visionOS: toolbar is an ornament along the bottom edge, no vertical toolbar, avoid pull-down menus in it. Not tvOS-specific guidance [HIG].
- **Liquid Glass behavior:** items sit on glass capsules; related items share one capsule (grouped), a separate capsule for primary action; badge support; hidden shared background option [unverified, behaviour; HIG only says the "primary" style separates and tints the action, Jun 9 2025 added "grouping bar items"].
- **Web:** `hig-toolbar-item` = `hig-button` with `variant="toolbar"` (borderless symbol, 44 pt hit area on touch [HIG], about 28 to 32 pt visual size on pointer [unverified]). Grouping: `hig-button-group` rendered as one glass capsule. APG [Toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/) when it is a container: `role=toolbar`, roving tabindex, arrow keys. Overflow: ResizeObserver-driven collapse into a `hig-menu` (owner of container is the layout researcher).

### 1.8 Activity view (share sheet)
[HIG Activity views](https://developer.apple.com/design/human-interface-guidelines/activity-views)

- **What:** system sheet/popover of sharing targets and actions (Copy, Print, Add to Reading List). Opened from the Share button. Supported on iOS, iPadOS and visionOS; not macOS (use share/action extensions via a toolbar Share button or context menu), tvOS, watchOS [HIG; the earlier draft said iOS/iPadOS only].
- **Rules [HIG]:** do not duplicate system actions (give similar custom ones a distinct title, e.g. "Print Transaction"); custom action icon centered in about 70x70 px; verb titles without company/product name; you cannot reorder system tasks but can exclude some; always use the Share button; extensions should be short, avoid stacked modals, report lengthy work in the main app.
- **Web:** cannot replicate system targets. Use Web Share API `navigator.share({title,text,url,files})` with `navigator.canShare()`; requires transient user activation and secure context [web, unverified here: the activation/secure-context requirement was not re-read from the spec]. Support (MDN BCD 2026-12-10): `navigator.share` Safari 12.1 (iOS 12.2), Chrome and Edge 128 on all desktop OSes (earlier only ChromeOS/Windows; Edge 93), Chrome Android 61, Firefox Android 79, Firefox desktop only behind `dom.webshare.enabled`; `canShare` Safari 14, Chrome 128, Firefox Android and desktop flag. Fallback: a `hig-activity-view` sheet (copy link, mailto, etc.), depends on the presentation researcher's sheet/popover. Tag: `hig-share-button` (button + native share + fallback slot). Full custom `hig-activity-view` = P2.

---

## 2. Selection and input

### 2.1 Toggle: switch, checkbox, radio, toggle button
[HIG Toggles](https://developer.apple.com/design/human-interface-guidelines/toggles)

- **What:** two opposing states. Styles: switch (both platforms), checkbox and radio (macOS), button that behaves like a toggle (all platforms).
- **iOS [HIG]:** switch only inside list rows (row text is the label); default green, recolor only with enough contrast; outside lists use a toggle button with an icon and state-changing background (e.g. Phone filter, blue highlight when on), no explanatory label.
- **macOS [HIG]:** switch for emphasized/group settings; mini switch in grouped form rows so row height matches other controls; checkbox for hierarchies (align on leading edge, indent for dependencies), states on/off/mixed (dash), title on trailing side, optional label introducing a group (baseline aligned with the first checkbox; the earlier draft said "above"); radio buttons: groups of two to five mutually exclusive options (selected = filled circle, deselected = empty, a rarely useful mixed dash exists), horizontal radios use equal spacing; for more than about 5 choices use pop-up button; a single on/off setting prefers a checkbox; do not swap existing checkboxes for switches. Not in toolbar or status bar. No additional considerations for tvOS, visionOS, watchOS.
- **Metrics:** iOS switch before iOS 26: 51x31, thumb 27 (31 minus 2x2 border) [oss: Ionic `$toggle-ios-width/height`, [toggle.ios.vars.scss](https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/toggle/toggle.ios.vars.scss)]; this matches the remembered UISwitch 51x31 but is not Apple's own number. iOS 26 switch: track 63x28, thumb 37x24, thumb grows to a glass lens about 58x37.5 while pressed [3p-measured: real UISwitch, [liquid-glass-electron PR 3](https://github.com/CharlExMachina/liquid-glass-electron/pull/3)]; Framework7 `--f7-toggle-width/height` 64x28 (commit "update iOS toggle", 2025-09-30) and Konsta `w-16 h-7`, thumb `w-7 h-7` are consistent [oss, S2/S3]. WWDC25 284 confirms only that "sizes are updated slightly for controls like UISwitch" [WWDC]. NSSwitch regular about 38x22, mini about 26x15, macOS checkbox box about 14 to 16 pt, radio about 16 pt: [unverified]. iOS checkbox/radio circle 22 px [oss: Framework7 `--f7-checkbox-size` / `--f7-radio-size`; Ionic checkbox icon 22 px pre-26] (iOS has no HIG checkbox; this is a third-party style). Labels: macOS Body 13 pt [HIG typography].
- **Motion:** switch thumb slides with spring, can be dragged; thumb stretches and turns glass while pressed (iOS 26): measured press crossfade about 65 ms then spring to 1.5625x scale, release settled by about 260 ms [3p-measured, same PR; frame analysis of a 120 fps recording]; Konsta uses 300 ms transitions [oss]. Track tints green [HIG: default switch colour is green]. Checkmark draws in; radio dot scales in [unverified, behaviour]. Haptic: light tick on iOS [unverified].
- **Web:** native `<input type=checkbox>`, `<input type=radio>`, and `<input type=checkbox switch>`: Safari 17.4 and iOS 17.4 only; Chrome, Edge and Firefox: not supported; status is non-standard/experimental in MDN BCD (2026-12-10). Treat `switch` as progressive enhancement and ship a custom `hig-switch` with `role=switch` (APG Switch: Space toggles, Enter optional) [web]. APG: [Switch](https://www.w3.org/WAI/ARIA/apg/patterns/switch/), [Checkbox](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/), [Radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/). Toggle button: [Button (toggle)](https://www.w3.org/WAI/ARIA/apg/patterns/button/) `aria-pressed`. Form: ElementInternals, `setFormValue(checked ? value : null)`, `:state(checked)`/`:state(indeterminate)` custom states. Keyboard: Space toggles; radios: arrows move and select, Tab enters group once; switch also Enter optional. Drag: pointer events with capture. Tags: `hig-switch`, `hig-checkbox`, `hig-radio`, `hig-radio-group`, `hig-toggle-button` (or `hig-button toggle`). Mixed state supported via `indeterminate`.

### 2.2 Slider
[HIG Sliders](https://developer.apple.com/design/human-interface-guidelines/sliders)

- **What:** pick a value in a continuous or stepped range; track fills from min to thumb; optional end icons.
- **Rules [HIG]:** min on leading side / bottom, max trailing / top (flip in RTL); consider adding a text field and stepper for wide ranges; iOS: not for audio volume (use volume view); macOS: tick marks (optionally labeled, usually min and max only), circular slider for cyclic values (rotation 0 to 360, thumb is a small circle, dots for ticks), live feedback, label with colon, tooltip showing value on hover; visionOS prefer horizontal; watchOS +/- buttons.
- **Platform [HIG]:** not supported on tvOS; watchOS slider is a row of discrete steps or a continuous bar with +/- buttons (custom glyphs allowed); iOS/iPadOS: not for audio volume (use a volume view); macOS: linear thumb is a "narrow lozenge", circular slider thumb a small circle with dots as ticks; prefer horizontal sliders (visionOS too).
- **Metrics:** iOS before 26: track 4 px, knob 26 px, hit height 42 px [oss: Ionic [range.ios.vars.scss](https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/range/range.ios.vars.scss)]. iOS 26: track 6 pt, thumb 37x24 pt capsule that becomes a 58x37.5 glass lens when held, control height 34 pt [3p-measured: real UISlider, [liquid-glass-electron PR 3](https://github.com/CharlExMachina/liquid-glass-electron/pull/3)]; Framework7 `--f7-range-bar-size` 6 px and knob 38x24, Konsta track `h-1.5` and thumb `w-9.5 h-6` agree within 1 px [oss, S2/S3]. The earlier "iOS thumb about 28 pt circle, track 4 pt" is therefore the pre-26 look (26 px knob in Ionic) and is superseded. macOS 26 thumb "about 21 pt circle" and track 4 to 5 pt: [unverified]; the HIG text still says "narrow lozenge" and was not updated for 26 (page change log: last change Jun 2023), so whether the macOS 26 thumb is a circle must be measured.
- **Motion:** thumb grows on press (iOS 26: capsule thumb turns into the glass lens, see above) [3p-measured for the end size; timing unverified]; value snaps with light haptic at ticks on iOS [unverified]; fill follows thumb without lag.
- **Web:** `<input type=range>` (style via `::-webkit-slider-*` / `::-moz-range-*`; Correction: there is no `appearance: base` for range in MDN BCD, the only `base*` appearance value is `base-select`, so custom range styling stays pseudo-element based). Range input support: Chrome 4, Firefox 23, Safari 3.1; tick marks via `list` Chrome at most 67, Firefox 109, Safari 12.1 (non-standard track in BCD); vertical orientation via `writing-mode` Chrome 124, Firefox 120, Safari 16.5. APG [Slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/) (`role=slider`, `aria-valuenow/min/max/valuetext`; multi-thumb: [Slider multi-thumb](https://www.w3.org/WAI/ARIA/apg/patterns/slidertwothumb/)). Form: native, or ElementInternals. Keyboard (APG, checked 2026-12-13): arrows; Page Up/Page Down optional, "larger than the step" (the earlier "10x" is not in the APG; choose it yourself); Home/End required. Vertical via `writing-mode`. Tag: `hig-slider` (`min,max,step,value,ticks,orientation`); circular `hig-circular-slider` P2.

### 2.3 Stepper
[HIG Steppers](https://developer.apple.com/design/human-interface-guidelines/steppers)

- **What:** minus/plus control that increments a value displayed in an adjacent field; the stepper itself shows no value.
- **Rules [HIG]:** make the affected value obvious; pair with a text field when ranges are large; macOS: Shift-click for larger increments (for example 10x).
- **Platform [HIG]:** supported on iOS, iPadOS, macOS, visionOS; not watchOS or tvOS. macOS: Shift-click changes by more than the default increment (for example 10x).
- **Metrics:** UIStepper 94x32 pt, NSStepper about 13x22: [unverified] (UIKit/AppKit docs JSON for UIStepper and NSStepper contain no point values, checked). Third-party iOS-look stepper heights: Framework7 34 / small 28 / large 48 px with radius 5 px; Konsta `h-8.5` / `h-7` / `h-12` [oss, S2/S3]. iOS 26 capsule glass segments: [unverified].
- **Motion:** press highlights half; press-and-hold auto-repeats with acceleration [unverified, behaviour].
- **Web:** `<input type=number>` has spinners but poor styling. APG [Spin Button](https://www.w3.org/WAI/ARIA/apg/patterns/spinbutton/) (`role=spinbutton` on the field itself). Recommended: `hig-stepper` standalone (two buttons, labelled "Increase/Decrease", `role=group`) and `hig-number-field` = text field + stepper as `spinbutton`. Form: ElementInternals with numeric value. Keyboard: Up/Down, PageUp/Down, Home/End. Tag: `hig-stepper`, `hig-number-field`.

### 2.4 Picker (value wheels) and Date picker
[HIG Pickers](https://developer.apple.com/design/human-interface-guidelines/pickers)

- **What:** choose single or multipart values from a medium-to-long list. Date picker is a picker specialization.
- **Rules [HIG]:** use for medium lists; short lists use a pull-down button (the earlier draft said segmented control; the HIG says pull-down button), very long lists use list/table (tables can have an index); predictable ordering; show in context (bottom of window or in a popover), not a separate view; minute interval (default 60 values) must divide 60. Platforms: also tvOS (SwiftUI) and watchOS (Digital Crown, wheels, navigation-link button); no additional considerations for visionOS.
- **Date picker iOS/iPadOS [HIG]:** styles compact (button showing value in accent color that opens a modal editor; edits confirmed by tapping outside), inline (calendar; time-only shows wheels in a button), wheels (also accepts keyboard entry), automatic. Modes: date, time, date and time, countdown timer (up to 23 h 59 min; not available in inline or compact styles). Order is locale-dependent.
- **macOS [HIG]:** textual (limited space, specific selections) or graphical (calendar browsing, range selection, clock face).
- **Metrics:** wheel row about 32 to 34 pt, wheel visible height about 216 pt, selection bar radius 8 to 10 pt, compact date button about 34 pt: all [unverified]. Font: iOS Body 17 pt [HIG typography]; "selected row larger or bold" [unverified]. Third-party reference only: Framework7 picker/datetime vars were not read (not measured here).
- **Motion:** wheels have inertia scrolling with snap and per-row light haptic; calendar month changes slide [unverified, behaviour].
- **Web:** native `<input type=date|time|datetime-local|month|week>` (a11y and mobile pickers excellent, styling poor; `showPicker()` Chrome 99, Firefox 101, Safari 16). Support (MDN BCD 2026-12-10): `date`/`time` Chrome 20, Firefox 57, Safari 14.1 (iOS 5); `datetime-local` Firefox 154 (!), Safari 14.1; `month` and `week`: Firefox no, desktop Safari no (iOS Safari yes), Chrome yes. So treat `month`/`week` as non-portable and `datetime-local` as new in Firefox; wheels via CSS scroll-snap listbox or `role=listbox` columns, APG [Date Picker Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) and [Listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/). Form: ElementInternals with ISO string, locale via `Intl.DateTimeFormat`/`Intl.Locale` (week start via `Intl.Locale.getWeekInfo()`: Chrome 130, Safari 17, Firefox 153 per BCD). Keyboard calendar grid: arrows day, PageUp/Down month, Shift+PageUp/Down year, Home/End week, Enter select. Tags: `hig-picker` (+ `hig-picker-column`), `hig-date-picker` with `mode`, `style="compact|inline|wheels|textual|graphical"`. Strategy suggestion: compact style = native input styled as a pill, graphical = custom calendar in a popover.

### 2.5 Color well
[HIG Color wells](https://developer.apple.com/design/human-interface-guidelines/color-wells)

- **What:** swatch that opens a color picker (system or custom). macOS: well highlights while active; supports drag and drop of colors between wells and from the picker [HIG]. Prefer the system picker (saved colors shared across apps) [HIG].
- **Platform [HIG]:** iOS, iPadOS, macOS, visionOS; not tvOS/watchOS.
- **Metrics:** iOS circular swatch with ring about 28 to 44 pt (UIColorWell); macOS well about 44x23 pt (NSColorWell): [unverified].
- **Web:** `<input type=color>` (opens the OS/browser picker; Chrome 20, Firefox 29, Safari 12.1). Correction: the `alpha` and `colorspace` attributes are NOT in Chromium: Safari 18.4 only, Firefox "preview", Chrome/Edge no, still experimental (MDN BCD 2026-12-10). CSS colour names accepted as value: Firefox 143, Safari 18.4, Chrome no. Wrap in `hig-color-well` (styled label + hidden input, or `showPicker()`); a custom picker (spectrum, sliders, swatches) is P2. EyeDropper API (Chrome/Edge 95 only, experimental) as optional extra. APG has no pattern. Form: native `input` or ElementInternals with hex string. Keyboard: Enter/Space opens. Tag: `hig-color-well`.

### 2.6 Segmented control
[HIG Segmented controls](https://developer.apple.com/design/human-interface-guidelines/segmented-controls)

- **What:** linear set of equal-width segments; single choice (iOS and macOS), multiple choice (macOS only), or a bar of action buttons with no selection state.
- **Rules [HIG]:** closely related choices affecting an object/state/view; keep type consistent (do not mix selection and action segments); about 5 to 7 segments wide, about 5 on iPhone; equal widths; text or images, not both mixed; noun labels, no introductory text needed for text labels; iOS: for switching related subviews (separate app sections use tab bar); macOS: tab view in main window area, segmented control in toolbar/inspector, tooltip per segment, label under icon segments, spring loading.
- **More [HIG]:** not supported on watchOS; macOS tab view (not segmented control) for main-area view switching, split view instead of a segmented control for content filtering; spring loading (macOS); focus-based selection (segments become selected when focus moves to them, so keep other focusable items away; the page text does not name the platform, tvOS is implied); visionOS shows a tooltip when looking at icon segments.
- **Metrics:** iOS 26 control height 32 pt (simulator-calibrated resting track height 32.0 pt, 2.0 pt thumb inset in a Flutter package; third-party, seen only in a search snippet, not opened: [liquid_glass_widgets PR 452](https://github.com/sdegenaar/liquid_glass_widgets/pull/452)) [3p-measured, weak]. Pre-26 corner radius 8 px [oss: Ionic [segment.ios.vars.scss](https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/segment/segment.ios.vars.scss)]. NSSegmentedControl regular 22 pt (macOS 26 about 28 pt), small 19, mini 15: [unverified]; [WWDC] macOS 26 controls are slightly taller and mini to medium are rounded rectangles. Font: iOS Subheadline 15 / macOS Body 13 [HIG typography]; the earlier "13 to 15 pt" is [unverified] for the control.
- **Motion:** selection pill slides to new segment with a spring and can be dragged across segments (iOS 26: glass lens expands while touched) [unverified, behaviour; the lens-on-press is consistent with the measured switch/slider thumb in 2.1/2.2].
- **Web:** two correct mappings: (a) single choice = `role=radiogroup` of `role=radio` (APG [Radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/)), arrow keys select; (b) multiple or action = buttons with `aria-pressed` in a `role=group`/toolbar. Not `role=tablist` unless it controls panels (then APG [Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)). Native: `<input type=radio>` set styled with CSS works well. Form: radio mode participates via ElementInternals (single value). Tags: `hig-segmented-control` with `hig-segment` children, `selection="single|multiple|none"`.

### 2.7 Text field
[HIG Text fields](https://developer.apple.com/design/human-interface-guidelines/text-fields)

- **What:** single-line editable text for small amounts of input.
- **Rules [HIG]:** placeholder is a hint (disappears) so also provide a label; secure field for passwords; size to expected content; evenly spaced, stacked, consistent widths; logical tab order; validate (email on blur, username/password before leaving); number formatter (locale!); wrap/truncate options with expansion tooltip; correct keyboard type on touch; iOS: trailing Clear button, leading icon for purpose and trailing for features; macOS: combo box when text plus list needed.
- **Metrics:** UITextField 34 pt, iOS 26 capsule 44 to 50 pt, NSTextField regular 22 pt / macOS 26 about 28 pt, macOS focus ring 3 pt at 50 to 60 percent: [unverified]. Third-party only: Xojo staff report macOS fields of 22 px and buttons of 20 px as the pre-Tahoe layout ([forum](https://forum.xojo.com/t/tahoe-control-sizes/85742), not measured by Apple) and wxWidgets says macOS 26 text fields are larger without giving numbers ([PR 25767](https://github.com/wxWidgets/wxWidgets/pull/25767)). Font: iOS Body 17 pt, macOS Body 13 pt [HIG typography]. iOS 26 text input height in open-source: Framework7 searchbar input 44 px pill [oss, S2], not a text-field spec.
- **Platform [HIG]:** also tvOS/watchOS (minimize typing); no additional considerations for tvOS and visionOS; show the right keyboard type on iOS/iPadOS/tvOS/visionOS.
- **States:** empty/placeholder, filled, focused, disabled, read-only, error, secure.
- **Web:** native `<input>`; APG none (native). Use `autocomplete`, `inputmode`, `enterkeyhint`, `type`, `pattern`, Constraint Validation. Form: for fidelity, wrap native `<input>` in shadow DOM and proxy via ElementInternals (re-implementing label association, autofill and IME is risky; autofill generally does not work through shadow DOM fields, so prefer `hig-text-field` as a styled wrapper around a slotted light-DOM `<input>` or a pure CSS class set [open question]). Clear button: `<button>` with `aria-label`. Tag: `hig-text-field` (attrs `type`, `invalid`, `clearable`, slots `leading`, `trailing`).

### 2.8 Text view
[HIG Text views](https://developer.apple.com/design/human-interface-guidelines/text-views)

- **What:** multi-line, scrollable, optionally editable/rich text. Leading aligned, label color. Make useful text selectable; Dynamic Type [HIG].
- **Platform [HIG]:** keyboard type matters on iOS/iPadOS; tvOS uses text fields for editable text (text view display only); no additional considerations for macOS, visionOS, watchOS.
- **Web:** `<textarea>` (plain; `field-sizing: content` for auto-grow: Chrome/Edge 123, Safari 26.2 (iOS 26.2), Firefox 152 per MDN BCD 2026-12-10, so now all three engines; the earlier "Chromium only / Safari lacks it" is outdated) or `contenteditable` (rich; large effort, out of scope). Tag: `hig-text-view` (wrap textarea; read-only mode = styled scroll region with `tabindex=0`). Rich text editor out of scope.

### 2.9 Search field
[HIG Search fields](https://developer.apple.com/design/human-interface-guidelines/search-fields)

- **What:** text field with magnifier icon, Clear button and placeholder; supports scope bar and tokens.
- **Rules [HIG]:** search-as-you-type; suggestions and recents; categorize results; scope bar (default broad, narrow later); tokens for filters (pair with suggestions).
- **Placement [HIG]:** iOS: search tab (standard tab landing page or button appearance that focuses the field immediately), bottom toolbar (field or button that expands above keyboard), top toolbar button, or inline above list (pin on scroll). iPadOS/macOS: trailing side of toolbar, top of sidebar, or dedicated sidebar/tab item; resizes with window; focus immediately in dedicated area unless iPad has only the virtual keyboard.
- **Also [HIG]:** two search-tab styles on iOS: standard tab (landing page with suggestions) and button appearance (focuses the field and shows the keyboard at once); bottom toolbar search (field or button) preferred when there is room, top when bottom content matters; tvOS has a search screen, watchOS has search too; no additional considerations for visionOS.
- **Metrics:** pre-26 iOS search field min height 36 px, radius 10 px, 17 px Cancel button [oss: Ionic [searchbar.ios.vars.scss](https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/searchbar/searchbar.ios.vars.scss); matches the remembered "about 36 pt, radius about 10"]. iOS 26: 44 px pill input [oss: Framework7 `--f7-searchbar-input-height` and `-border-radius` 44px]; a Flutter wrapper also uses 44 pt for its native glass search bar (third-party, snippet only). The "48 to 50 pt floating bottom capsule" and macOS "22 to 28 pt pill" are [unverified].
- **Motion:** field expands from toolbar button to full width with keyboard (shared element morph) [HIG: "it animates into a search field above the keyboard"], Cancel button slides in [unverified, behaviour].
- **Web:** `<input type=search>` (native clear `x` via `::-webkit-search-cancel-button`; `enterkeyhint=search`), wrap with `<search>` landmark (Chrome/Edge/Firefox 118, Safari 17 per BCD) or `role=search` [web]. Autocomplete suggestions: APG [Combobox with listbox popup](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) (`aria-autocomplete=list`), `<datalist>` is poor to style. Keyboard: Esc clears then blurs, Enter submits, Down opens suggestions. Form: native input. Tags: `hig-search-field` (+ `hig-search-scope` using segmented control, tokens use `hig-token-field`).

### 2.10 Combo box (macOS only)
[HIG Combo boxes](https://developer.apple.com/design/human-interface-guidelines/combo-boxes)

- **What:** text field plus dropdown button of predefined values; custom entries are allowed but not added to the list.
- **Rules [HIG]:** meaningful default, introductory label with colon, items no wider than the field.
- **Web:** APG [Editable combobox with list autocomplete](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) (`role=combobox`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, popup `role=listbox`). Native fallback: `<input list=id>` + `<datalist>`. Form: ElementInternals or wrap native input. Keyboard: Down/Alt+Down opens, Up/Down navigate, Enter accepts, Esc closes/clears. Tag: `hig-combo-box`. Also reusable as the engine for pop-up button and search suggestions.

### 2.11 Token field (macOS only)
[HIG Token fields](https://developer.apple.com/design/human-interface-guidelines/token-fields)

- **What:** text field that converts typed text into discrete, selectable, draggable tokens (Mail recipients); suggestions while typing; each token can have a context menu; also used for search tokens.
- **Rules [HIG]:** add value with a token context menu; allow extra commit triggers besides comma (for example Return); tune suggestion delay (default immediate).
- **Web:** no native element and no APG pattern. Build as: container `role=group`, inner `<input role=combobox>`, tokens as `<span role=option>`/buttons in a `listbox`-like sequence with roving focus and Backspace-to-select-then-delete; remove via `button[aria-label="Remove X"]`. Hard bits: caret/selection across tokens, paste splitting, drag reorder (Pointer Events, optional), IME. Form: multiple values via `FormData` (ElementInternals `setFormValue(FormData)`). Tag: `hig-token-field`, `hig-token`.

### 2.12 Virtual keyboard (iOS/iPadOS/tvOS/visionOS/watchOS)
[HIG Virtual keyboards](https://developer.apple.com/design/human-interface-guidelines/virtual-keyboards)

- **What:** system on-screen keyboard; app chooses keyboard type and Return key type; can provide custom input view, input accessory view above keyboard (Jun 9 2025 guidance: relevant controls only, apply Liquid Glass or use a standard toolbar, use the keyboard layout guide), or system-wide keyboard extension (iOS/iPadOS/tvOS; not for secure or phone-number fields). Not supported in macOS; on visionOS the keyboard is a movable window; on watchOS only on large-enough screens (else dictation/Scribble). No shortcuts; play the standard keyboard sound in custom input views [HIG].
- **Web (cannot and should not draw the system keyboard):** control via `inputmode` (`numeric`, `decimal`, `tel`, `email`, `url`, `search`), `enterkeyhint` (`go`, `search`, `send`, `done`, `next`), `autocomplete` tokens, `autocapitalize`, `autocorrect`, `spellcheck`. Layout: `VirtualKeyboard` API (`navigator.virtualKeyboard.overlaysContent`: Chrome/Edge 94 only, experimental) or `visualViewport` resize events (Chrome 61, Firefox 91, Safari 13) to keep inputs and an input-accessory bar (`hig-keyboard-accessory`, sticky bar above keyboard) visible; CSS `env(keyboard-inset-height)` (Chrome/Edge 94 only, experimental). `enterkeyhint` Chrome 77, Firefox 94, Safari 13.1 (BCD). A custom input view (for example numeric keypad) can be a component using `inputmode="none"` plus its own buttons; this harms accessibility, P2. Tag: documentation + utilities only; optional `hig-keyboard-accessory`.

### 2.13 Digit entry view
[HIG Digit entry views](https://developer.apple.com/design/human-interface-guidelines/digit-entry-views)

- **What:** tvOS only; full-screen line of digit slots for PIN/passcode with a digit-specific keyboard, optional title and prompt, secure variant shows asterisks [HIG]. Not supported on iOS, iPadOS, macOS, visionOS, watchOS.
- **Web:** relevant analogue is a one-time-code/PIN input: `autocomplete="one-time-code"`, `inputmode=numeric`, paste splitting, one hidden real input plus visual cells (best for autofill/a11y). Tag: `hig-code-field` (P2; not an HIG iOS/macOS component, own decision).

---

## 3. Status

### 3.1 Progress indicators (bar, circular, spinner, refresh)
[HIG Progress indicators](https://developer.apple.com/design/human-interface-guidelines/progress-indicators)

- **What:** transient indicator while work runs. Determinate (known duration; bar fills leading to trailing, circular fills clockwise) or indeterminate (spinner; macOS also indeterminate bar).
- **Rules [HIG]:** prefer determinate; steady pace; keep moving; switch indeterminate to determinate when possible; never morph circular to bar; short specific description (avoid "Loading"); consistent location; Cancel (and Pause if cancel loses work with confirmation).
- **iOS [HIG]:** refresh control = specialized activity indicator revealed by pull-down, optional short title, also refresh automatically. **macOS [HIG]:** spinner for background or constrained space, avoid labelling spinners.
- **Platform [HIG]:** no additional considerations for tvOS/visionOS (visionOS: white over scene background, tintable); spinner is the only indeterminate shape on all platforms.
- **Metrics:** iOS bar track 4 px, fully rounded (radius 9999px) [oss: Ionic [progress-bar.ios.vars.scss](https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/progress-bar/progress-bar.ios.vars.scss), pre-26; matches the remembered 4 pt]; Framework7 iOS bar is 6 px, radius 16 px [oss, S2] (conflict: 4 vs 6, measure). Spinner: Framework7 `--f7-preloader-size` 20 px (iOS) [oss, S2]; the remembered iOS 20/37 pt and macOS 32/16/10 pt, bar 6 pt macOS: [unverified]. UIActivityIndicatorView and NSProgressIndicator docs JSON contain no point values (checked).
- **Motion:** spinner = rotating radial ticks with fading trail (12 ticks, about 1 rev/s; ring in macOS 26) [unverified, behaviour]; bar animates width with ease; indeterminate bar slides a stripe/capsule [unverified, behaviour].
- **Web:** `<progress>` (determinate; no `value` = indeterminate) and `role=progressbar` with `aria-valuenow/min/max`, `aria-valuetext`, `aria-busy` on region; spinner = `role=progressbar` or `role=status` with visually hidden text. Style `::-webkit-progress-*`, `::-moz-progress-bar` or build with divs. Refresh control: pull-to-refresh via touch events plus `overscroll-behavior`; Chrome Android has native pull-to-refresh to disable deliberately; P2. Tags: `hig-progress` (`value`, `max`, `variant="bar|circular"`), `hig-spinner`, `hig-refresh-control` (P2).

### 3.2 Activity rings
[HIG Activity rings](https://developer.apple.com/design/human-interface-guidelines/activity-rings)

- **What:** Apple Fitness Move/Exercise/Stand rings. iOS, iPadOS (HealthKit) and watchOS; not macOS, tvOS, visionOS [HIG]. On iOS without a paired Apple Watch only the Move ring (approximation) appears; with a watch all three. Rule list also includes specific RGB colours for labels and a ban on use in icons, marketing and notifications.
- **Rules [HIG]:** only for Activity data, single person, never recolor/filter/opacity, always on black, outer margin at least inter-ring distance, no decoration/branding, label colors per ring.
- **Web:** brand-restricted and HealthKit-specific, so do not ship as an official component. Generic multi-ring progress would violate the "do not replicate for other purposes" rule, so name it differently (`hig-ring-progress`) or skip. P3/skip. Implement with SVG `circle` + `stroke-dasharray` if built.

### 3.3 Gauge and level indicator
[HIG Gauges](https://developer.apple.com/design/human-interface-guidelines/gauges)

- **What:** current value on a circular or linear path over a range; standard (marker) or capacity (fill) styles; accessory variant matches watch complications and Lock Screen widgets. Supported on iOS, iPadOS, visionOS, watchOS and macOS; not tvOS. macOS also has level indicators (capacity continuous = translucent track with solid bar, discrete = equally sized segments that fill completely; rating; relevance, rarely) [HIG].
- **Rules [HIG]:** succinct labels for current value and both endpoints (VoiceOver reads visible ones); gradient fill can communicate meaning; macOS: continuous for large ranges, change fill color at thresholds (default green), tiered state for color sequences.
- **Web:** `<meter>` (`min,max,low,high,optimum`; native color state for low/high via `::-webkit-meter-*`) or `role=meter` [web]. Circular gauge via SVG arc. Tags: `hig-gauge` (`variant="linear|circular"`, `style="standard|capacity"`), `hig-level-indicator` (discrete segments, thresholds).

### 3.4 Rating indicator (macOS only)
[HIG Rating indicators](https://developer.apple.com/design/human-interface-guidelines/rating-indicators)

- **What:** row of star (or custom) symbols; shows whole symbols only, fixed spacing; allow inline rank editing; custom symbol must read as a rating [HIG].
- **Web:** no native. Interactive: `role=radiogroup` of radios (APG radio) or `role=slider` with `aria-valuetext="3 of 5 stars"`; read-only: `role=img` with `aria-label` or `<meter>`. Form: ElementInternals with number. Keyboard: arrows, Home/End. Hover preview on pointer. Tag: `hig-rating`.

---

## 4. Content

### 4.1 Label
[HIG Labels](https://developer.apple.com/design/human-interface-guidelines/labels)

- **What:** uneditable text. System label colors: label (primary), secondary, tertiary (unavailable), quaternary (watermark) [HIG]. Prefer system fonts and Dynamic Type; make useful text selectable.
- **Metrics [HIG, verified against `typography.json`, 2026-12-13]:** iOS/iPadOS default (Large) size: Large Title 34, Title 1 28, Title 2 22, Title 3 20, Headline 17 semibold, Body 17, Callout 16, Subhead 15, Footnote 13, Caption 1 12, Caption 2 11 (leading 41/34/28/25/22/22/21/20/18/16/13). macOS built-in text styles: Large Title 26, Title 1 22, Title 2 17, Title 3 15, Headline 13 bold (emphasized: heavy), Body 13, Callout 12, Subheadline 11, Footnote 10, Caption 1 10 (medium), Caption 2 10 (medium weight) (leading 32/26/22/20/16/16/15/14/13/13/13). All values in the earlier draft were correct; two nits: iOS name is "Subhead" in the HIG table, macOS "Subheadline". Typography is another doc; only consumption here.
- **Platform [HIG]:** four system label colours (label, secondary, tertiary = unavailable, quaternary = watermark); watchOS adds date and timer text components.
- **Web:** semantic HTML (`<label>`, `<p>`, headings), CSS classes/tokens; `font: -apple-system-body` works in Safari only, so ship own scale with `rem` and `clamp`; Dynamic Type equivalent = user font-size setting honored by `rem`. Tag: `hig-label` (text style + color role via attributes, also a "label with icon" row) P1; or CSS utilities only. `<label for>` for form association belongs to each control.

### 4.2 Image view
[HIG Image views](https://developer.apple.com/design/human-interface-guidelines/image-views)

- **What:** displays an image (PNG/JPEG/PDF); typically non-interactive; use a button for clickable images; macOS image well for editable/drop target; use symbols for icons; contrast for overlaid text; consistent sizes for animation [HIG]. visionOS also shows 2D, stereoscopic and spatial photos; no additional considerations for iOS/iPadOS.
- **Web:** `<img>`/`<picture>`; `alt` required; object-fit and aspect-ratio; optional placeholder blur, rounded concentric corners. Tag: `hig-image` (thin wrapper, P2) or none.

### 4.2b Image well (macOS only) - added 2026-12-13
[HIG Image wells](https://developer.apple.com/design/human-interface-guidelines/image-wells) (own page; missing from the earlier draft)

- **What [HIG]:** an editable image view: select it to copy, paste or delete (Delete key) its image; drag a new image in without selecting it. Revert to a default image when cleared if the well requires an image; make the standard Copy/Paste menu items available. Not supported on iOS, iPadOS, tvOS, visionOS, watchOS.
- **Web:** drop target (`dragover`/`drop`, `DataTransfer.files`) + hidden `<input type=file accept="image/*">` fallback, `paste` event for Cmd/Ctrl+V, Delete/Backspace key to clear, `role=button` with label, live preview via `URL.createObjectURL`. Form: ElementInternals with a `File`/`FormData` value. Keyboard: Enter/Space opens file chooser. Tag: `hig-image-well` (P2, S). No metrics in the HIG [unverified for AppKit NSImageView well bezel].

### 4.3 Chart
[HIG Charts](https://developer.apple.com/design/human-interface-guidelines/charts)

- **What:** Swift Charts: marks (bar, line, point and combos), axes (fixed/dynamic range, ticks, grid lines), descriptive content (title, summary), color not sole carrier, full accessibility (VoiceOver, Audio Graphs, keyboard navigation per mark) [HIG].
- **Web:** large scope. Options: wrap an existing renderer (D3/uPlot/Observable Plot) or provide only tokens (palette, axis typography) and a11y pattern: `role=img` with `aria-label`+`aria-describedby` summary plus a data `<table>` alternative; interactive points focusable with `aria-label` per mark, arrow-key navigation; sonification is optional (Web Audio). Tag: `hig-chart` (P2, L). Charts are best left to a library; ship a theme.

### 4.4 Web view
[HIG Web views](https://developer.apple.com/design/human-interface-guidelines/web-views)

- **What:** embedded web content; provide back/forward only when users browse; do not build a browser [HIG].
- **Web:** meaningless for a web lib (it is the web). Closest: `<iframe>` with sandbox, `title`, lazy loading. Skip or document as an iframe styling recipe. Tag: none (`hig-frame` optional P3).

---

## 5. Disclosure controls

[HIG Disclosure controls](https://developer.apple.com/design/human-interface-guidelines/disclosure-controls)

- **Disclosure triangle [HIG]:** shows/hides a view or list level; points inward from the leading edge (right in LTR) when collapsed, down when expanded; needs a descriptive label ("Advanced Options"); Finder list tree is the model.
- **Disclosure button [HIG]:** chevron button next to a control (macOS Save panel); points down when hidden, up when shown; near the controlled content; at most one per view.
- **iOS/iPadOS/visionOS [HIG]:** available through the SwiftUI view (`DisclosureGroup`); macOS uses AppKit triangle and button. Not on tvOS/watchOS. The triangle points inward from the leading edge when collapsed (so it flips in RTL) and down when expanded; the button points down when hidden, up when shown.
- **Metrics:** triangle about 9x9 to 13 pt glyph, chevron rotation duration about 0.2 to 0.35 s: [unverified]. Hit area at least 44x44 pt for touch is the general button rule [HIG Buttons], not stated on this page.
- **Motion:** glyph rotates [unverified, behaviour]; content height animates open/closed with `interpolate-size: allow-keywords` or `calc-size()` (Chrome/Edge 129 only; Firefox no; Safari only in a preview build, experimental in BCD) or the portable `grid-template-rows: 0fr to 1fr` trick; `::details-content` pseudo-element Chrome/Edge 131, Firefox 143, Safari 18.4 [web, BCD 2026-12-10].
- **Web:** `<details><summary>` (native; `name=` attribute for exclusive accordions: Chrome 120, Firefox 130, Safari 17.2; `::details-content` styling as above; `interpolate-size` not portable yet) [web]. APG [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) (button with `aria-expanded`, `aria-controls`). Form: none. Keyboard: Enter/Space. Tags: `hig-disclosure` (`variant="triangle|button"`, `open`, slots `summary`, default) wrapping `<details>`; tree usage (Finder-like) belongs to a list/tree component by another researcher.

---

## 5b. Coverage check against the HIG component list (added 2026-12-13)

Source: `components.json` plus the eight category pages (`menus-and-actions`, `selection-and-input`, `status`, `content`, `layout-and-organization`, `navigation-and-search`, `presentation`, `system-experiences`), fetched 2026-12-13. 54 component pages in the first seven categories plus 10 system experiences (counted from the category JSON, 2026-12-13).

| HIG category | Pages | Where covered |
|---|---|---|
| Menus and actions | buttons, pop-up-buttons, pull-down-buttons, menus, context-menus, edit-menus, toolbars, activity-views | this doc 1.1 to 1.8 |
| Menus and actions | dock-menus, the-menu-bar | doc 06 (macOS chrome) |
| Menus and actions | home-screen-quick-actions (iOS/iPadOS only, max 4 actions, title + optional subtitle + icon, launched from the app icon) | **new: not a web-component concern.** Closest web analogue is the PWA manifest `shortcuts` member; no component. Decision to skip is an open question (Q16) |
| Menus and actions | ornaments (visionOS only) | **new: skip** (visionOS); toolbars/tab bars as ornaments belong to doc 06. Open question Q16 |
| Selection and input | color-wells, combo-boxes, digit-entry-views, pickers (incl. date pickers), segmented-controls, sliders, steppers, text-fields, toggles, virtual-keyboards | this doc 2.1 to 2.13 |
| Selection and input | image-wells | **added as 4.2b** (was only mentioned in 4.2) |
| Navigation and search | search-fields, token-fields | this doc 2.9, 2.11 |
| Navigation and search | path-controls, sidebars, tab-bars | doc 06 |
| Status | activity-rings, gauges, progress-indicators, rating-indicators | this doc 3.1 to 3.4 |
| Content | charts, image-views, text-views, web-views | this doc 4.3, 4.2, 2.8, 4.4 |
| Layout and organization | labels, disclosure-controls | this doc 4.1, 5 |
| Layout and organization | boxes, collections, column-views, lists-and-tables, lockups, outline-views, split-views, tab-views | doc 06 |
| Presentation | action-sheets, alerts, page-controls, panels, popovers, scroll-views, sheets, windows | doc 06 |
| System experiences | app-shortcuts, complications, controls, live-activities, notifications, snippets, status-bars, top-shelf, watch-faces, widgets | out of scope for a web library (OS-surface features); not mentioned in doc 06 either. Listed here so they do not fall between the two docs. Confirm skip: Q16 |

Pages that do not exist as JSON (HTTP 404, checked 2026-12-13): `date-pickers`, `navigation-bars`, `inspectors`, `tooltips`. Tooltips are covered inside Buttons, Toolbars and Text fields (expansion tooltip) only. Scroll-view, page-control and other container pages were not re-verified here (doc 06 owns them).

---

## 6. Summary table

Complexity: S = under 1 day of work; M = few days; L = a week+ or heavy a11y/behaviour risk. Dependencies: **mat** materials (glass), **spr** springs/motion tokens, **ico** icon/symbol set, **ovl** overlay layer (popover/anchor positioning, top layer, focus management), **typ** typography tokens, **frm** form-associated base class.

| Component | Tag (placeholder) | Tier | Complexity | Depends on |
|---|---|---|---|---|
| Button (all styles, roles, loading) | `hig-button` | P0 | M | mat, spr, ico, typ, frm |
| Button group / toolbar item | `hig-button-group` | P0 | S | button, mat |
| Switch | `hig-switch` | P0 | M | mat, spr, frm |
| Checkbox | `hig-checkbox` | P0 | S | spr, ico, frm |
| Radio + radio group | `hig-radio`, `hig-radio-group` | P0 | S | frm |
| Text field | `hig-text-field` | P0 | M | typ, ico, frm |
| Segmented control | `hig-segmented-control` | P0 | M | mat, spr, frm |
| Slider | `hig-slider` | P0 | M | mat, spr, frm |
| Menu (+ items, groups, submenus) | `hig-menu` | P0 | L | mat, spr, ico, ovl |
| Pull-down button | `hig-pull-down-button` | P0 | S (on menu) | menu, button, ovl |
| Pop-up button (select) | `hig-pop-up-button` | P0 | M | menu or native select, ovl, frm |
| Progress (bar + circular) | `hig-progress` | P0 | S | spr, typ |
| Spinner | `hig-spinner` | P0 | S | none |
| Label / text styles | `hig-label` (or CSS) | P0 | S | typ |
| Disclosure (triangle, button) | `hig-disclosure` | P0 | S | ico, spr |
| Search field | `hig-search-field` | P1 | M | text field, ico, mat, spr |
| Context menu | `hig-context-menu` | P1 | M | menu, ovl |
| Stepper / number field | `hig-stepper`, `hig-number-field` | P1 | M | button, frm |
| Text view | `hig-text-view` | P1 | S | typ, frm |
| Date picker (compact + graphical) | `hig-date-picker` | P1 | L | ovl, mat, frm, Intl |
| Picker (wheels) | `hig-picker` | P1 | L | spr, frm, scroll-snap |
| Gauge / level indicator | `hig-gauge`, `hig-level-indicator` | P1 | S to M | typ |
| Combo box | `hig-combo-box` | P1 | L | ovl, frm, listbox a11y |
| Toggle button | `hig-toggle-button` | P1 | S | button |
| Color well | `hig-color-well` | P1 | S (native) / L (custom picker) | frm, ovl |
| Share button (Web Share) | `hig-share-button` | P1 | S | button, ico |
| Token field | `hig-token-field` | P2 | L | combo box, ovl, frm |
| Rating indicator | `hig-rating` | P2 | S | ico, frm |
| Edit menu | `hig-edit-menu` | P2 | L | menu, ovl, Selection API |
| Activity view (fallback sheet) | `hig-activity-view` | P2 | M | presentation sheet, mat |
| Refresh control | `hig-refresh-control` | P2 | M | spinner, spr |
| Image view | `hig-image` | P2 | S | none |
| Image well (macOS only) | `hig-image-well` | P2 | S | frm |
| Home Screen quick actions | n/a | skip (iOS OS surface; PWA `shortcuts` manifest only) | n/a | Q16 |
| Ornament | n/a | skip (visionOS) | n/a | Q16 |
| Chart (theme + a11y wrapper) | `hig-chart` | P2 | L | typ, external lib |
| Keyboard accessory / helpers | `hig-keyboard-accessory` | P2 | S | mat |
| Code (OTP/PIN) field | `hig-code-field` | P2 | M | frm |
| Circular slider | `hig-circular-slider` | P2 | M | spr, frm |
| Activity rings | n/a | skip | M | brand/usage restrictions |
| Web view | n/a | skip | n/a | iframe recipe only |
| Digit entry view | n/a | skip (tvOS) | n/a | covered by code field |

---

## 7. Build notes and risks

- **Reusable cores:** (1) `popover` + anchor positioning wrapper used by menu, pop-up, combo box, date picker, tooltip; (2) a roving-focus/listbox engine used by menu, listbox, picker, combo box, segmented control; (3) a form-associated base class; (4) spring/press-feedback mixin.
- **Native-first policy suggestion:** wrap native elements where a11y/mobile UX is better than a rebuild (`select`, `input type=date|color|range|search`, `details`, `progress`, `meter`, `dialog`), and only restyle. Custom shadow-DOM rebuilds lose autofill, password managers, spellcheck, IME fidelity (text fields) and mobile pickers.
- **Safari reality (re-checked 2026-12-13, MDN BCD):** Safari 27 now ships customizable select (`appearance: base-select`) and `field-sizing` shipped in Safari 26.2; Safari still lacks the VirtualKeyboard API, `navigator.vibrate`, `prefers-reduced-transparency`, `interpolate-size` (preview only), `input[type=month]` on desktop, and ships `<input switch>` alone. Firefox lacks customizable select (flag only). Keep progressive enhancement and re-check at implementation time.
- **macOS vs iOS control shape:** [WWDC] on macOS 26 only large and extra-large controls are capsules (mini to medium stay rounded rectangles) and heights increased; on iOS 26 glass defaults to a capsule. The earlier "both moved toward capsules" was too broad. Numbers are still [unverified] where not tagged otherwise; extract real values from Apple's current design kits in a dedicated token task (section 10).
- **Accessibility parity:** every pattern above maps to an APG pattern except token field and chart; these two need custom a11y design and testing with VoiceOver, NVDA, JAWS.
- **Legal/branding:** Activity rings and SF Symbols have usage restrictions (SF Symbols cannot be redistributed outside Apple platforms per license); the icon dependency needs its own decision (see Open questions).

## 8. Open questions (for the project owner)

1. **Tag prefix:** keep neutral `hig-`, or pick a distinct product prefix? (Using `hig-` may imply Apple endorsement.)
2. **Native-wrapping vs full custom** for text field, select, date, color, range: accept lighter styling fidelity for correct autofill/mobile pickers/a11y, or full custom rebuilds?
3. **Browser support floor:** evergreen Safari 26 + Chromium + Firefox only, or support older Safari? Decides use of `popover`, anchor positioning, `appearance: base-select`, `@property`, `::details-content` versus JS fallbacks.
4. **Glass strategy:** real `backdrop-filter` refraction (SVG filter displacement) vs flat blur approximation; and the behaviour under `prefers-reduced-transparency` and `prefers-contrast`.
5. **Metrics source of truth:** OK to derive control heights/radii/fonts from Apple Design Resources (check license) or from measurement of real devices? The [unverified] numbers above have no source; the [3p-measured] and [oss] ones are third-party approximations. Sub-question found 2026-12-13: the only kits Apple links today are the "27" Figma files for iOS/iPadOS and macOS (no 26 kit linked); do we target 26 values or the 27 kits, and who obtains the Figma file (needs a login)?
6. **Platform skin selection:** auto by `pointer`/UA, explicit attribute (`platform="ios|macos"`), or one blended "Apple-like" look? Do macOS-only controls (combo box, token field, rating, checkbox/radio styling) ship for all pointers?
7. **Icons:** SF Symbols cannot be redistributed on the web. Ship an open icon set that mimics SF, require the consumer to supply icons, or ship minimal built-ins (chevron, checkmark, magnifier, clear)?
8. **Haptics and sound:** ignore, optional Android vibrate, or Web Audio click sounds for keyboard-like input?
9. **Menus:** `role=menu` strict APG behaviour vs simpler popover lists; and priority of submenu support and iOS small/medium icon-row layouts in v1.
10. **Edit menu / context menu on touch:** intercept long-press (risks fighting native text selection) or only offer context menu via explicit trigger?
11. **Charts:** wrap a third-party renderer, provide theme only, or leave out of scope?
12. **Activity rings, digit entry, web view:** confirm skipping (brand restriction, tvOS-only, meaningless on web).
13. **Form integration depth:** all value controls form-associated from day one (ElementInternals, validity, autofill limits), and are React/Vue wrappers expected to support `v-model`/controlled values (`input`/`change` event contract)?
14. **Date picker scope:** wrap native inputs first, or custom calendar + wheels from the start (locale/calendar systems/timezone handling is a big surface)?
15. **Rich text view:** explicitly out of scope (textarea only)?
16. **HIG components with no web analogue (added 2026-12-13):** confirm skipping Home Screen quick actions (maybe a PWA `shortcuts` docs page), ornaments (visionOS), and the whole "System experiences" category (widgets, Live Activities, complications, notifications, controls, status bars, top shelf, watch faces, snippets, App Shortcuts).
17. **Browser floor, now with data:** with Safari 26.2 / Chrome 135 / Firefox 147 as the floor, `popover`, anchor positioning, `command`/`commandfor`, `field-sizing`, ElementInternals and `:state()` need no fallback; customizable select needs Safari 27 and has no Firefox support; `<input switch>` is Safari-only; `prefers-reduced-transparency` is not in Safari. Which floor, and is a plain-select baseline acceptable for Firefox (and Safari 26)?
18. **Which Apple release do metrics target?** Apple Design Resources now links 27 kits; macOS 26 control heights are documented only as "slightly taller" ([WWDC25 310](https://developer.apple.com/videos/play/wwdc2025/310/)). Target 26 as the brief says, or the newest kits? Third-party iOS 26 measurements may not match 27.
19. **Use of third-party measurements:** is it acceptable to ship tokens from [3p-measured]/[oss] sources (switch 63x28, slider thumb 37x24, etc.) as provisional values, labelled and replaced after a device measurement, or must they wait for a first-party measurement?
20. **HIG text lagging the OS 26 look:** the Sliders page still describes a "narrow lozenge" macOS thumb; the HIG pages for sliders, toggles, steppers, pickers and segmented controls have no 2025/2026 change-log entry. Treat the HIG text as lagging the OS 26 look and prefer measurement over HIG prose for shape?

---

## 9. Verification log (2026-12-13)

Method: all fetches on 2026-12-13 with `curl`/WebFetch; raw copies kept in the session scratchpad only. Result codes: OK = confirmed, FIXED = corrected in place above, ADDED, UNVERIFIED = no source found (marked in text), N/A.

### 9.1 Completeness (HIG feed)

| Check | Result | Source |
|---|---|---|
| Root feed + components index | OK: `human-interface-guidelines.json` 200, `components.json` 200; it lists 8 category pages, each fetched | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/components.json |
| Every control-level page covered | FIXED: missing `image-wells` (ADDED 4.2b), `home-screen-quick-actions` and `ornaments` (ADDED as skip rows, Q16). Container pages are all in doc 06 except those three, `image-wells` and the 10 System experiences pages | category JSONs, e.g. https://developer.apple.com/tutorials/data/design/human-interface-guidelines/menus-and-actions.json |
| `date-pickers`, `navigation-bars`, `inspectors`, `tooltips` have no JSON | OK (404 HTML) | e.g. https://developer.apple.com/tutorials/data/design/human-interface-guidelines/date-pickers.json |

### 9.2 Content (33 HIG pages re-fetched: buttons, pop-up-buttons, pull-down-buttons, menus, context-menus, edit-menus, toolbars, activity-views, toggles, sliders, steppers, pickers, color-wells, segmented-controls, text-fields, text-views, search-fields, combo-boxes, token-fields, virtual-keyboards, digit-entry-views, progress-indicators, activity-rings, gauges, rating-indicators, labels, image-views, charts, web-views, disclosure-controls, image-wells, home-screen-quick-actions, ornaments)

| Claim | Result |
|---|---|
| Change-log dates (Buttons Dec 16 2025 / Jun 9 2025; Toolbars Dec 16 2025; Menus Jun 8 2026 / Jul 28 2025; Search Jun 8 2026 / Jun 9 2025; Virtual keyboards Jun 9 2025) | OK |
| Hit region 44x44, visionOS 60x60; visionOS sizes 28/32/44/52/64; macOS image button about 10 px; activity icon about 70x70 | OK; visionOS size names and the 60 pt spacing rule ADDED |
| Segmented 5 to 7 / about 5 on iPhone; radio 2 to 5 and more than about 5 use pop-up; submenu one level, about 5 items; context menu about 3 groups; toolbar title under 15 chars; countdown max 23:59; minute interval divides 60 | OK |
| Button roles, loading state, macOS button types, help button max 1 | OK |
| Pop-up button: not for actions/multi-select/submenus; not tvOS/watchOS | OK |
| Pull-down: minimum three items; action sheet (iOS) vs popover (iPadOS) | OK (iPadOS detail ADDED) |
| Menus: layouts small(4)/medium(3)/large, visionOS small+large | OK |
| Context menu invocation | FIXED: Control-click/secondary click also on iPadOS; more rules ADDED |
| Edit menu: "show only relevant commands" | FIXED: HIG says remove or dim; double-tap invocation, no tvOS/watchOS ADDED |
| Activity view platforms | FIXED: also visionOS; macOS via extensions |
| Toggles: checkbox group label "above" | FIXED: label introduces group, baseline-aligned with first checkbox |
| Pickers: short list -> segmented control | FIXED: HIG says pull-down button |
| Slider/stepper/color well/segmented/text field/text view/search platform and rules | OK, details ADDED |
| Virtual keyboard platforms | FIXED: also visionOS, watchOS (large screens) |
| Activity rings platforms | FIXED: iOS, iPadOS, watchOS |
| Gauge platforms | FIXED: not tvOS; macOS level indicator types |
| Rating indicator, combo box, token field macOS only; digit entry tvOS only | OK |
| Disclosure triangle/button direction and rules | OK |
| Label colours and text-style tables (iOS 11 sizes + macOS 11 sizes) | OK against https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json (nit: iOS name is "Subhead") |
| Charts: marks, axes, accessibility | OK (not re-read in depth; page supported on all platforms) |

### 9.3 Metrics (sources)

| ID | Source | What it gave |
|---|---|---|
| S1 | Ionic iOS theme (pre-iOS 26 look) https://github.com/ionic-team/ionic-framework/tree/main/core/src/components | switch 51x31 (thumb 27), range track 4 / knob 26 / hit 42, searchbar input 36 / radius 10, segment radius 8, progress bar 4, popover 200 wide / radius 10, item min-height 44, action sheet radius 13 / button 56, checkbox 22 |
| S2 | Framework7 vars (iOS theme; toggle updated 2025-09-30) https://github.com/framework7io/framework7/tree/master/src/core/components | toggle 64x28, button 34 / small 28 / large 48, stepper 34 / 28 / 48, range bar 6 / knob 38x24, searchbar 44 pill, progress 6, preloader 20, checkbox/radio 22 |
| S3 | Konsta UI classes https://github.com/konstaui/konsta/tree/master/src/shared/classes | toggle `w-16 h-7`, thumb `w-9.5 h-6` (assuming Tailwind spacing 0.25 rem per unit, config not read), button `h-8.5 / h-7 / h-12`, range track `h-1.5` |
| S4 | Third-party measurement of real iOS 26 UISwitch/UISlider https://github.com/CharlExMachina/liquid-glass-electron/pull/3 | switch 63x28, thumb 37x24, lens 58x37.5, slider track 6, thumb 37x24, height 34, press timings |
| S5 | WWDC25 Build an AppKit app with the new design https://developer.apple.com/videos/play/wwdc2025/310/ | qualitative: new extra large size, mini/small/medium taller, shapes per size, auto layout, compatibility API |
| S6 | WWDC25 Build a UIKit app with the new design https://developer.apple.com/videos/play/wwdc2025/284/ | qualitative: sizes of controls like UISwitch updated slightly, capsule glass, morphing menus |
| S7 | HIG typography tables | all label sizes (exact) |

Dead ends (no numbers): UIKit/AppKit/SwiftUI docs JSON for ControlSize, UISwitch, UISegmentedControl, UIStepper, NSStepper, NSSwitch, NSSearchField, UISearchBar, NSProgressIndicator, UIActivityIndicatorView (no point values; only `ControlSize` cases confirmed: https://developer.apple.com/tutorials/data/documentation/swiftui/controlsize.json); the HIG feed (only the numbers listed in section 0); `design/resources` kits (see below). Other third-party hits not opened or inconclusive: PureBasic forum macOS 30/24/18 (https://www.purebasic.fr/english/viewtopic.php?t=87595), Xojo forum (https://forum.xojo.com/t/tahoe-control-sizes/85742), wxWidgets PR (https://github.com/wxWidgets/wxWidgets/pull/25767), an iOS 26 slider CodePen copy (https://gist.github.com/giladbarnea/72730cd6be393ef9f2df4d0fa3c8d0de; authored CSS, not a measurement, ignored).

Apple Design Resources (https://developer.apple.com/design/resources/): lists Figma community files for iOS and iPadOS 27 (https://www.figma.com/community/file/1651309003795292092/ios-and-ipados-27) and macOS 27 (https://www.figma.com/community/file/1651309434229735362/macos-27), watchOS 26, visionOS 26, and a Sketch link (https://www.sketch.com/s/04c24d8b-38fb-4afb-8836-36617e022f02). Figma returns 403 to unauthenticated fetches and the REST API needs a token; Sketch is a script-rendered viewer. The page links direct `.dmg` downloads (SF Pro returned HTTP 200, 220 MB; the others were not requested): SF fonts and symbols, tvOS 18 and visionOS 2 Sketch kits, bezels, icon templates. No direct download of an iOS/macOS control kit is linked. Not readable without login.

### 9.4 Web claims (MDN browser-compat-data 8.1.13, 2026-12-10, via https://unpkg.com/@mdn/browser-compat-data/data.json; reference engines Chrome 159, Edge 159 (BCD still said 158; corrected 2026-12-13 per https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel: Edge stable 159.0.4402.55, 2026-12-10), Firefox 162, Safari 27.2)

| Claim in earlier draft | Result today |
|---|---|
| `popover` | OK: Chrome 114, Firefox 125, Safari 17 |
| CSS anchor positioning | FIXED/OK: Chrome 125, Firefox 147, Safari 26 (`anchor-name`, `anchor()`); `position-area` Chrome 129; `position-try-fallbacks` 128; `position-anchor` fully standard only from Chrome/Firefox 151, Safari 27 |
| `command`/`commandfor` | OK: Chrome 135, Firefox 144, Safari 26.2 |
| `appearance: base-select` | FIXED: Chrome 135, Safari 27, Firefox no (flag 149); `::picker()` no Firefox |
| `appearance: base` for range | FIXED: does not exist |
| ElementInternals / form-associated | OK: Chrome 77, Firefox 93 (form API 98), Safari 16.4; `:state()` Safari 17.4; Safari lacks `connectedMoveCallback` |
| `field-sizing` | FIXED: Chrome 123, Safari 26.2, Firefox 152 |
| `input type=date/time` | OK; `datetime-local` Firefox only 154; `month`/`week` no Firefox, no desktop Safari |
| `input type=color` `alpha`/`colorspace` | FIXED: Safari 18.4 only, not Chromium |
| `input checkbox switch` | OK: Safari 17.4 only, non-standard/experimental |
| Web Share | OK/FIXED details: Safari 12.1, Chrome/Edge 128 desktop, Firefox desktop flag only |
| `navigator.vibrate` | OK: Chromium only; removed from Firefox 129 |
| VirtualKeyboard API / `env(keyboard-inset-*)` | OK: Chromium only, experimental |
| iOS Safari `contextmenu` on long press | OK: not supported (WebKit bug 213953); `-webkit-touch-callout` iOS Safari only |
| `::details-content`, `details[name]`, `interpolate-size` | OK/FIXED: 131/143/18.4; 120/130/17.2; interpolate-size Chrome only |
| `prefers-reduced-transparency` | Added: experimental, no Safari |
| `Intl.Locale.getWeekInfo` | OK: Chrome 130, Safari 17, Firefox 153 |
| EyeDropper | OK: Chrome/Edge 95 only |
| WAI-ARIA APG links | OK: 16 of 16 URLs return 200 with the expected pattern titles; keyboard rows re-read for Slider, Switch, Spinbutton, Menu button, Radio, Select-only combobox. FIXED: Slider Page Up/Down is optional and has no "10x"; Menu button Up Arrow opens and focuses the last item |
| Edge stable version (cross-check 2026-12-13) | FIXED: 159.0.4402.55 (2026-12-10), not 158; BCD 8.1.13 was stamped before Edge 159 shipped |
| Anchor positioning "full" floor (cross-check 2026-12-13) | OK, confirmed against BCD 8.1.13: `anchor-name`, `anchor()`, `position-area`, `position-try-fallbacks` carry no partial flag from Chrome 125/129/128, Firefox 147, Safari 26; only `position-anchor` is partial until Chrome/Firefox 151, Safari 27. Doc 02 s3.1 corrected to match. https://github.com/mdn/browser-compat-data/blob/main/css/properties/position-anchor.json |
| iOS minimum touch target (cross-check 2026-12-13) | OK, both docs right: Apple's Accessibility page table gives iOS/iPadOS default control size 44x44 pt and minimum 28x28 pt; the Buttons page says a button "needs a hit region of at least 44x44 pt" as a general rule. 44 = default/recommended hit region, 28 = floor. https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json , .../buttons.json |
| Switch size sources S1/S2/S4 (cross-check 2026-12-13) | OK, not a contradiction: three generations. Ionic `toggle.ios.vars.scss` `$toggle-ios-width: 51px; $toggle-ios-height: 31px` (classic UIKit, pre-26); Framework7 `toggle-vars.less` iOS theme `--f7-toggle-width: 64px; --f7-toggle-height: 28px` (iOS 26 styles; file last changed 2025-09-30; its Material theme is 52x32); S4 measured iOS 26 63x28. F7 64x28 and the measurement 63x28 agree within 1 px; Ionic 51x31 is the old look. So 63x28 is the only iOS 26 value with a measurement behind it; 51x31 describes the classic look. No Apple page prints either. https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/toggle/toggle.ios.vars.scss , https://github.com/framework7io/framework7/blob/master/src/core/components/toggle/toggle-vars.less |
| Not re-checked | Clipboard API user-gesture rules, `webkit` pseudo-element styling details, Floating-UI behaviour, autofill inside shadow DOM (listed as risk) |

## 10. Still to measure

Source of truth is an Apple design kit or a device/simulator. Best route: log in to Figma, duplicate Apple's iOS/iPadOS and macOS community files, read control frames with a personal access token through the Figma REST API (or Dev Mode); fallback: build a tiny SwiftUI/UIKit/AppKit test app and print `intrinsicContentSize`/`fittingSize` per `controlSize` in the iOS 26 simulator and on a macOS 26 machine.

1. Button heights and radii per ControlSize on iOS 26 (regular, small, large, extra large) and macOS 26 (mini, small, regular, large, extra large); confirm the iOS "about 50 pt" large button.
2. macOS 26 NSSwitch (regular, mini), checkbox box, radio dot, NSStepper, NSSegmentedControl, NSTextField, NSSearchField, NSPopUpButton heights; macOS 26 slider thumb shape and size, track thickness.
3. iOS 26 UIStepper, UISegmentedControl (confirm 32), UITextField, UISearchBar and the floating search capsule, menu row height, menu radius and max width, context menu preview radius.
4. Picker wheel row height, visible height, selection bar radius; compact date button; color well sizes (iOS and macOS).
5. Progress: iOS bar 4 vs 6 pt, spinner sizes (iOS and macOS), macOS bar thickness.
6. Disclosure triangle/chevron glyph size and animation duration.
7. Type: control-internal font sizes (menu items, segment labels) per platform (HIG gives text styles, not which style each control uses).
8. Motion timings for menu open, hover-intent delay, switch/slider glass lens (only the switch is measured, by a third party).
9. Focus ring thickness and opacity on macOS 26 (remembered 3 pt, 50 to 60 percent: unverified).
10. Whether iOS 26.x/27 changed any of the 3p-measured values (S4 does not state the iOS point release).
