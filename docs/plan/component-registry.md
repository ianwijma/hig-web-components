# Build plan: groundwork and component registry

Status: **plan.** Owner decisions P1 to P18 (2026-12-14) are worked in and marked **D: Pn**. All decisions live in [../decisions.md](../decisions.md). What is still open is in the last section, "Still open".

Sources: decisions.md, open-questions.md, hig/README.md, hig/01 to 13, `prototypes/glass-switch/`, `packages/*`.

## How to read this

| Mark | Meaning |
|---|---|
| **D: Qn / D: Pn** | Settled by a decision in decisions.md |
| **U: Qn** | Planned around a "To be confirmed" proposal (Q17). Not a decision. |
| **extra** | Not a HIG component page; shipped as an extra (D: P8, P18). 16 in total. |
| **blocked** | Waits on a research task |
| G1, G2 ... | Groundwork task |
| C0-01 ... | Component. First number = tier. (C, not T, so it does not clash with glass tiers T0 to T3 in doc 03.) |

Principles from decisions.md that apply to every row:
- **Library, not framework.** Components offer options; the app chooses.
- **Browser default, Apple by config.** Where a sensible browser behaviour exists, it is the default. Global config switches to Apple's.
- **Native first (D: P6).** Native browser technology and native events wherever one exists. A custom event only when no native event fits, then `glass-` prefixed.
- **One tag per variant (D: P14).** Variants are separate tags; they may share a base class (B5).

## What exists today

| Part | State |
|---|---|
| `packages/core` | Vite lib build, `tsc` types, CEM analyzer config. `src/index.ts` is `export {}`. No Lit in use yet (Lit is a root dev dependency only). |
| `packages/react`, `packages/vue` | Empty `export {}`. No wrapper generation. |
| Storybook 11 + a11y addon | Configured, no stories. |
| Playwright | Axe + screenshot per story, light and dark. Runs on 0 stories. |
| `prototypes/glass-switch/` | Proven shapes: spring solver + shared rAF loop, `<glass-surface>` (attrs `radius`, `tint`, `variant`, `renderer`), renderer interface, `Glass.use()`, per-surface `renderer` override, auto-detect, bench, watchdog. Motion values are inline per component. |

---

# Part A: Groundwork

Do these before any component. Order is the proposed order; "depends on" is the hard order.

## A1. Task list

| ID | Title | Scope | Depends on | Done when |
|---|---|---|---|---|
| G1 | Package conventions | Folder per component, file and tag names, slot and part names, attribute vs property rules, side-effect-free imports for tree shaking (D: Q24). **Events (D: P6):** use native events (`input`, `change`, `toggle`, `beforetoggle`, `close`, `cancel`, `command`, `invalid`, `scroll`, `scrollend`, `focus`, `blur`); a custom event only when none fits, named `glass-*`, listed in the CEM with the reason. One tag per variant (D: P14), shared base classes allowed. | none | A conventions page exists; a lint or CI check enforces file layout, the `glass-` prefix (D: Q23) and that every custom event is `glass-` prefixed and documented. |
| G2 | Base element class | `GlassElement` on **Lit (D: P5)**: lifecycle, reflected attributes, `:state()` custom states, shadow root with `delegatesFocus`, config subscription hook (G3), platform and size hooks. | G1 | An empty test element extends it; attributes reflect; states show in `:state()`. |
| G3 | Configuration system | Global `configure()` set once at app top, `<glass-config>` areas (D: P2), per-component overrides. Resolution order D: P1 (A2). Two channels: CSS settings ride the cascade; behaviour settings resolve in JS. | G2 | Every setting in A2 resolves through one function; a test covers component, area, global and default for one setting of each kind. |
| G4 | Design tokens | Colour (12 accents x 4 variants, labels, fills, backgrounds, light/dark), accent on all three levels (D: P13), type scale scalable vs fixed (D: Q15), spacing, radii derived concentric (`inner = outer - padding`), platform size sets from doc 10 (iOS / macOS, automatic by pointer, D: Q1, P3), density by `pointer`. One TS source generates CSS custom properties. | G1 | Token CSS builds; a story shows every token in iOS and macOS, light and dark; no component may hard-code a value. |
| G5 | Icons | Shared icon base class and one **wrapper tag per icon set** (D: P15). Tabler first (`glass-tabler-icon`, D: Q16). Sets can be mixed freely on one page; no global icon setting. Size and stroke matched to text styles, RTL flip list. Animation presets per **U: Q17**. | G4 | Tabler icons render at every text style; a page mixes two sets; unused icons drop out of a test bundle. |
| G6 | Inter font add-on | Optional entry that loads Inter and sets the font token. Default stays the system font stack (D: Q14). | G4 | Importing the add-on swaps the font; not importing it ships zero font bytes. |
| G7 | Motion foundation | Spring solver (D: Q10, own closed form, prototype shape), motion tokens from one TS source to CSS `linear()` (D: Q11, duration + bounce with presets smooth / snappy / bouncy, or raw stiffness / damping / mass), Reduce Motion rule (D: Q12: move becomes fade, no bounce, drag still follows the finger). Shared **motion map** (A3) every component declares. Rule from doc 02: gesture or interruptible = JS spring, else CSS `linear()`. | G2, G3, G4 | A test element declares enter, exit, press, state and drag; all five run, can be interrupted, and switch to fades under Reduce Motion. |
| G8 | Glass surface core + CSS renderer | `<glass-surface>`, renderer registry, one frame loop, live switching with state kept, per-surface override, default method CSS (D: P4). **See-through levels** (five presets `frosted`, `thick`, `regular`, `thin`, `clear`, D: P15, G8b-a; A2), tint, press, 35% dim for the clearest level. Reduce Transparency / Increase Contrast via media query + manual global setting (D: Q7). CSS renderer = T1 blur + tint + rim. | G2, G3, G4, G7 | Prototype `glass-switch` behaviour reproduced in TS; switching renderer or level mid-animation keeps state; works in Safari, Chrome, Firefox. |
| G9 | SVG renderer | SVG lens (T2). Chromium only; engine check by engine, not `CSS.supports` (doc 12 bug 4). | G8 | Renders in Chromium; reports "not supported" on WebKit and Firefox and steps down. |
| G10 | WebGL renderer | In core (D: Q5). One shared canvas, declared backdrop by default (JS `setGlassBackdrop(source)` plus `<glass-backdrop>`, D: G10-a), html-in-canvas opt-in (D: Q6 leaves the source to the developer). Cap of 16 surfaces counting only those in view, extras silently use CSS (D: G10-b). Glass over glass: both stay WebGL, no CSS fallback (D: G10-c). Context loss handling. | G8 | Declared-backdrop scene renders on desktop, Android, iPhone; cap, overlap (both WebGL) and context loss give no wrong pixels. |
| G11 | Auto-pick helper + watchdog | Optional helper, a separate chunk core loads itself when `autoPick` is on (D: G11-a): small bench on the page's own `auto` surfaces (D: G11-c), cached result, order WebGL > SVG > CSS (D: Auto-pick). Watchdog steps down one tier, never up, and only `auto` surfaces (D: G11-b). Coverage check is all or nothing (D: G11-d, doc 12 iPhone run). | G8, G9, G10 | Helper returns a method and caches it; second load skips the bench. |
| G12 | Interaction primitives | Press controller (pointer, touch, keyboard, cancel on drag-out), hover gated by `(hover: hover)`, focus ring (browser or Apple, A2), roving focus and listbox engine, typeahead, shared key maps. Invokers via native `commandfor` / `command` (D: P6). | G2, G7 | Button-like and listbox-like test elements pass keyboard and pointer tests. |
| G13 | Form association | Mixin on `ElementInternals`: value, validity, reset, restore, disabled, labels (D: Q19). Pattern for wrapping a native input inside the shadow root and re-dispatching its native `input` / `change` / `invalid` (D: Q18, P6). | G2 | A test control submits, resets, restores and validates inside a plain `<form>` and fires only native events. |
| G14 | A11y helpers | Live-region announcer, ARIA across shadow roots (internals reflection), label wiring, detection of reduced transparency, more contrast, forced colours, reduced motion. | G2, G3 | Helpers unit-tested; axe clean on test elements. |
| G15 | Overlay layer | Top layer via native `popover` / `<dialog>` and their events (`beforetoggle`, `toggle`, `close`, `cancel`), CSS anchor positioning (always set `position-anchor`), invokers via `commandfor`, dismissal (Esc, light dismiss, guard via `cancel`), focus trap and return, scroll lock, `inert` background, modal manager (one modal at a time), adaptive presentation (popover becomes sheet in compact width). | G7, G12, G14 | A test popover and a test modal pass focus, dismissal and scroll-lock tests on the browser floor (D: Q21) with native events only. |
| G16 | Gestures and scrolling | Drag tracker with velocity, thresholds, rubber band, swipe, fling to spring handoff, scroll-linked hooks (edge effect, minimise on scroll). Browser scrolling by default, iOS-style by config (D: Q13). Touch gestures on by default with keyboard alternatives (D: P11); pointer-driven sheets and swipes (**D: Q20**). Drag and drop helper on native DnD events with keyboard alternative. | G7, G3 | Drag test element follows the finger 1:1 and settles with the handed-over velocity. |
| G17 | Layout and environment | Size class compact/regular from container queries, safe-area insets, logical properties for RTL, window active/inactive state, titlebar insets for Electron/Tauri, fullscreen and visibility hooks. | G3, G4 | A test shell switches size class by container width and reads insets. |
| G18 | Navigation and app state | Navigation stack model; push/pop via the Navigation API and View Transitions where present, router by events only (**D: Q20**), selection model, undo manager with labelled stack, restore-state hooks. | G7, G16 | Push/pop test with back swipe and keyboard back; undo stack test. |
| G19 | Localisation helpers | `Intl` wrappers for dates, numbers, lists, calendars, first weekday; direction from `dir`/`lang`. | G1 | Date and number format tests in 3 locales incl. one RTL. |
| G20 | Storybook pattern | Story template per component: default, states, sizes. Global toolbar for platform, colour scheme, renderer, glass level, accent, motion, text sizing. Docs page from CEM. | G1, G3 | Template used by a test element; toolbar switches all globals live. |
| G21 | Test pattern | Playwright per story: visual snapshot matrix (iOS/macOS x light/dark x CSS renderer; SVG in Chromium only; WebGL manual), axe, reduced-motion run, keyboard interaction tests. | G20 | CI runs the matrix on the test element; failures block merge. |
| G22 | Custom elements manifest | JSDoc conventions for attributes, properties, events (native and custom marked), slots, parts, CSS properties, base class; CEM analyzer in CI; manifest is the single source for docs and wrappers. | G1 | Manifest validates in CI and lists every public API of the test element. |
| G23 | Definition of done | Per-component checklist (A4). Added to the PR template. | G20, G21, G22 | Checklist in repo and linked from the PR template. |
| G24 | Groundwork pilot | Build C0-01 surface, C0-03 Tabler icon, C0-09 spinner, C1-01 button, C1-06 switch end to end on G1 to G23. The spinner is in because the button's loading state needs it (D: P7). Fix groundwork gaps found. | G1 to G23 | All five pass A4; no component-specific workaround remains in groundwork. |
| G25 | React wrappers | Generated from the CEM (props, native and custom events, slots as children). No per-component hand work. | G22, G24 | Wrappers for the pilot build, type-check and pass a smoke test; regenerate is one command. |
| G26 | Vue wrappers | Same as G25 for Vue, incl. `v-model` on form controls via native `input` / `change` (D: Q19, P6). | G22, G24 | Same as G25 for Vue. |
| G27 | Native window material helper | Optional helper for Electron and Tauri window vibrancy (D: Q9). | G8 | Helper sets a window material in one Electron and one Tauri sample. |
| G28 | TV focus engine | D-pad spatial focus, focus lift and parallax, remote key map. Needed by tvOS components (tier 9, C7-16). | G7, G12 | A grid of test tiles moves focus by arrow keys and lifts the focused tile. |
| G29 | Chart library research (D: P12) | Evaluate existing chart libraries against our needs: animated enter and value changes (motion map), Apple chart look, light/dark and accent tokens, a11y (audio graphs or data table), custom-element friendly, size, licence. Use one if it fits; build our own only if none does. | G4, G7 | A short comparison with a verdict, and the owner confirms the pick (confirmed 2026-12-14: D3 hybrid, D: G29). Unblocks C3-17. |
| G31 | Glass morph engine | Shapes morph from a source control into an overlay and back (`morph` motion key, A3) in all three renderers, with a Reduce Motion fade (D: Q12) and the `motion-morph` setting. Consumers: menus, pull-down and pop-up buttons, quick actions preview lift; popovers and alerts later. | G7, G8, G15, S01 | A test overlay morphs from its source and back, can be interrupted, and fades under Reduce Motion, in all three renderers. |

## A2. Configuration system (G3)

### Settings

Scope: **Global** = set once at app top only. **Three levels** = global, `<glass-config>` area, and component (D: P1, P2). Split accepted (D: P15) with the icon set removed and glass levels added.

| Setting | What it controls | Scope | Default | Basis |
|---|---|---|---|---|
| `renderer` | Glass method: `css` / `svg` / `webgl` / `auto` | Three levels (also single surface) | `css` | D: Q30, P4 |
| `glassLevel` | See-through level, about five presets from frosted (not see-through) to clear. Names: `frosted`, `thick`, `regular`, `thin`, `clear` | Three levels | `regular` | D: P15, G8b-a, G8b-c |
| `platform` | Size set and shapes: `auto` / `ios` / `macos` (later `tvos`, `watchos`, `visionos`) | Three levels | `auto`: touch = iOS, mouse = macOS | D: Q1, P3 |
| `controlSize` | Size step (iOS small / medium / large; macOS where measured) | Three levels | medium | doc 10 |
| `colorScheme` | `auto` / `light` / `dark` | Three levels | `auto` (browser `prefers-color-scheme`) | browser default |
| `accent` | `apple-blue` / `browser` (CSS `AccentColor`) / any custom colour | Three levels | `apple-blue` | D: Q25, P13 |
| `font` | Font family token | Global only | system font stack | D: Q14 |
| `textSizing` | `scalable` (rem) / `fixed` (Apple pt) | Global only | `scalable` | D: Q15 |
| `textScale` | Dynamic Type style multiplier | Global only | 1 (follows browser font size) | doc 04 s1.6 |
| `scrolling` | `browser` / `ios` (bounce, sides) | Three levels (per scroll view) | `browser` | D: Q13 |
| `sheetBy` (attribute `sheet-by`) | `window` / `container`: whether the width of the window or of the container (horizontal size class) makes a popover a sheet | Three levels | `window` | D: G15a-a |
| `motion` | `auto` / `full` / `reduced` / `none` | Three levels | `auto` (follows `prefers-reduced-motion`) | D: Q12 |
| `motionEnter`, `motionExit`, `motionPress`, `motionState`, `motionDrag`, `motionScroll`, `motionMorph`, `motionLoop` (attributes `motion-enter` ... `motion-loop`) | `auto` / `none` / `smooth` / `snappy` / `bouncy` | Three levels | `auto` (the token in the component's motion map) | D: P1, A3 |
| `transparency` | `auto` / `reduced` (frostier) / `full` | Global only | `auto` (media query); manual: `<html transparency>` attribute or `configure()`; the attribute wins | D: Q7 |
| `contrast` | `auto` / `more` | Global only | `auto` (media query); manual: `<html contrast>` attribute or `configure()`; the attribute wins | D: Q7 |
| `webglBackdrop` | `declared` / `html-in-canvas` / `none` | Three levels (also single surface) | `declared` | D: Q6 |
| `webglMaxSurfaces` | Cap of in-view surfaces before silent CSS fallback | Global only | 16 | D: G10-b |
| `autoPick` | Load the bench helper, cache its pick and run the watchdog; `renderer: auto` surfaces follow it (CSS when off) | Global only | off | D: Auto-pick, G11-a |
| `focusRing` | `browser` / `apple` | Global only | `browser` | browser default |
| `contextMenu` | `browser` (native menu, right-click only) / `apple` (long press, preview lift) | Three levels | `browser` | browser default |
| `editMenu` | `browser` native selection menu / `apple` custom | Global only | `browser` | browser default |
| `share` | `web-share` (OS sheet) / `apple` (library sheet) | Three levels | `web-share` | browser default |
| `gestures` | Sheet drag, back swipe, swipe actions, pull to refresh | Three levels | on, with keyboard alternatives | D: P11 |
| `longPressDuration` (attribute `long-press-duration`) | Hold time of a long press, in ms (a number above 0) | Three levels | 500 (Apple `minimumPressDuration`) | D: S46-i |
| `longPressMovement` (attribute `long-press-movement`) | How far the pointer may move during a long press, in px (0 or more) | Three levels | 10 (Apple `allowableMovement`) | D: S46-i |
| `systemApis` | Use real browser features for system experiences (Web Notifications, PWA shortcuts) next to the look-alike | Global only | on where available | D: P10 |
| `windowInactiveDim` | Dim controls when window loses focus (macOS) | Global only | off | browser default |
| `haptics` | `navigator.vibrate` on Chromium Android | Global only | off | browser default |
| `locale` / `dir` | Formatting and direction | Three levels | from `lang` / `dir` | browser default |

Not a setting: the icon set. Each set has its own wrapper tag and sets mix freely (D: P15, G5).

### Resolution (D: P1, P2)

| Step | Source | Example |
|---|---|---|
| 1 | Setting on the component | `<glass-button renderer="webgl">` |
| 2 | Nearest area: a `<glass-config>`, or a shadow host for its shadow tree (G3) | `<glass-config renderer="svg">...</glass-config>`, `<glass-button renderer="svg">` for the glass inside the button |
| 3 | Global config | `configure({ renderer: 'css' })` |
| 4 | Built-in default | table above |

- Global-only settings skip steps 1 and 2 and warn in dev builds.
- CSS-only settings (colour scheme, accent, font, text sizing) resolve through the CSS cascade and custom properties, no JS.
- Live change: changing global or area values updates mounted components (prototype `Glass.use()` shape).

## A3. Motion map (G7)

Every component declares its animations in one static map. The runner picks CSS `linear()` or a JS spring per doc 02 and applies Reduce Motion.

| Key | Meaning | Example |
|---|---|---|
| `enter` / `exit` | Appear, disappear | sheet slides up; menu scales from source |
| `press` | Pointer or key down | scale 0.96, glass press glow |
| `state` | Value or mode change, named states | switch on/off; tab selection |
| `drag` | Gesture follows finger, then springs | slider thumb; sheet detent |
| `scroll` | Linked to scroll position | large title collapse; tab bar minimise |
| `morph` | Shape change between glass shapes | button group merge; menu from button |
| `loop` | Repeats while active | spinner; indeterminate progress |

Each entry names a motion token (e.g. `spring.snappy`). Apps can override a token per component (`motion-press="none"`) through G3.

## A4. Definition of done (G23)

Working copy with the check for each item: [definition-of-done.md](../definition-of-done.md).

- [ ] Tag `glass-*`, one tag per variant (D: P14), folder and names per G1; side-effect-free import
- [ ] Uses tokens only; iOS and macOS sizes (or "n/a" with reason)
- [ ] Light and dark; every glass level; Reduce Transparency and Increase Contrast
- [ ] If glass: works in all three renderers (D: Q30) and live switching keeps state
- [ ] Honours every relevant G3 setting at all four resolution steps
- [ ] Motion map declared; Reduce Motion behaviour checked
- [ ] Events: native events only, or each custom `glass-*` event justified in the CEM (D: P6)
- [ ] Keyboard and screen reader per named APG pattern; axe clean
- [ ] Value control: form-associated, reset, restore, validity (D: Q19)
- [ ] Wraps the native element where one exists (D: Q18), or records why not
- [ ] RTL checked
- [ ] Stories per G20; visual snapshots per G21
- [ ] Full CEM docs incl. base class; React and Vue wrappers regenerate cleanly
- [ ] No copied code (D: Q29); no Apple fonts, icons or artwork (D: Q14, Q16)
- [ ] Tracker: set the task status by editing the `"status"` value of the task's line in the inlined JSON in [tracker/index.html](tracker/index.html), as described in [tracker/README.md](tracker/README.md): "progress" at start, "review" when the pull request is open, "done" after the merge. The edit travels in the task's own pull request.

## A5. Events (D: P6, P17)

Native events each group uses, and the few places where no native event fits.

| Group | Native events | Candidate custom events (only if no native fits) |
|---|---|---|
| Value controls (tiers 1, 2) | `input`, `change`, `invalid` | none |
| Popovers, menus, tooltips, tips | `beforetoggle`, `toggle`; items via `command` / `click` | none |
| Dialog-based (sheets, alerts, panels) | `close`, `cancel`, `beforetoggle`, `toggle` | `glass-detent-change`, `glass-detent-settle` (sheet detent) |
| Disclosure, accordion | `toggle` (from `<details>`) | none |
| Lists, tables, collections | `change` (selection), native DnD events | `glass-reorder`, `glass-sort`, `glass-swipe-action` (built, S14, owner exception to P6), `glass-swipe-toggle` (built, S14) |
| Navigation (stack, tab bar, sidebar) | `change` (selection), Navigation API `navigate` | `glass-push`, `glass-pop` if Navigation API is missing (only from the `NavigationStack` helper; no component fires them, S33-g) |
| Refresh control | none | `glass-refresh` |
| Scroll views | `scroll`, `scrollend` | none |

The candidate list is checked per component at build time; each survivor is documented in the CEM.

---

# Part B: Component registry

Columns:
- **Glass**: yes / no / optional.
- **Anim**: words from A3 (press, state, enter/exit, drag, scroll, morph, loop).
- **Native**: native element it wraps (D: Q18), or "custom" with reason.
- **Form**: form-associated (D: Q19).
- **Plat**: iOS, macOS, both, tvOS, watchOS, visionOS, all.
- **Depends**: groundwork IDs and component IDs.
- Shared base classes per row: see B5.

## Tier 0: Primitives (14)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C0-01 | Glass | `glass-surface` | Materials (Liquid Glass) | The glass layer every glass component uses | yes | press, state, morph, enter/exit | custom (no native) | no | G8, G9, G10, G7 | all |
| C0-02 | Glass | `glass-effect-group` | Materials (glass container) | Merges and morphs nearby glass shapes | yes | morph | custom | no | C0-01 | all |
| C0-03 | Icons | `glass-tabler-icon` | SF Symbols (Tabler stand-in) | Tabler icon sized to text style | no | state (symbol effects) | `<svg>` | no | G5, G7 | all |
| C0-04 | Icons | `glass-svg-icon` | extra | App's own SVG icon, same sizing rules | no | state | `<svg>` | no | G5 | all |
| C0-05 | Text and images | `glass-text` | Labels / Typography | Text in an Apple text style | no | state (numeric content change) | `<span>` | no | G4 | all |
| C0-06 | Layout | `glass-separator` | Layout (divider) | Thin 1 pt divider, inset options | no | none | `<hr>` | no | G4 | all |
| C0-07 | Layout | `glass-scroll-view` | Scroll views | Scroll area with edge effect | optional | scroll, drag | native overflow | no | G16, G17, C0-01 | all |
| C0-08 | Text and images | `glass-image` | Image views | Image with fit, corner, load fade | no | enter/exit | `<img>` | no | G4, G7 | all |
| C0-09 | Small indicators | `glass-spinner` | Progress indicators (activity) | Indeterminate spinner | no | loop, enter/exit | custom (no native spinner) | no | G7 | all |
| C0-10 | Small indicators | `glass-badge` | extra (SwiftUI badge) | Count or dot on icons, tabs, rows | no | state (pop on change) | `<span>` | no | G4, G7 | all |
| C0-11 | Small indicators | `glass-disclosure-triangle` | Disclosure controls (triangle glyph) | Triangle that rotates open | no | state | custom glyph | no | C0-03, G7 | macOS, iOS |
| C0-12 | Small indicators | `glass-disclosure-chevron` | Disclosure controls (button glyph) | Chevron that flips up and down | no | state | custom glyph | no | C0-03, G7 | macOS, iOS |
| C0-13 | Text and images | `glass-avatar` | extra | Person image or initials | no | enter/exit | `<img>` / `<span>` | no | C0-08 | all |
| C0-14 | Text and images | `glass-kbd` | extra | Keyboard shortcut display (menus, tips) | no | none | `<kbd>` | no | G4 | macOS, iPadOS |

## Tier 1: Core controls (14)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C1-01 | Buttons | `glass-button` | Buttons | Text button; style, role, size, loading | optional | press, state, enter/exit | `<button>` | yes (submit/reset) | G12, G13, C0-01, C0-03, C0-09 | all |
| C1-02 | Buttons | `glass-icon-button` | Buttons (icon only) | Icon-only button, tailored to Tabler | optional | press, state | `<button>` | yes (submit/reset) | C1-01 base, C0-03 | all |
| C1-03 | Buttons | `glass-link` | extra | Styled text link | no | press | `<a>` | no | G12 | all |
| C1-04 | Buttons | `glass-button-group` | Buttons / Toolbars (grouping) | Groups buttons into one glass shape | yes | morph, press | `role=group` | no | C1-01, C0-02 | all |
| C1-05 | Toggles | `glass-toggle-button` | Toggles (button style) | Button that stays on or off | optional | press, state | `<button aria-pressed>` | yes | C1-01 base, G13 | all |
| C1-06 | Toggles | `glass-switch` | Toggles (switch) | On/off switch | yes (thumb) | press, state, drag | `<input type=checkbox switch>` | yes | G12, G13, G16, C0-01 | all |
| C1-07 | Toggles | `glass-checkbox` | Toggles (checkbox) | Check, uncheck, mixed | no | press, state | `<input type=checkbox>` | yes | G12, G13, C0-03 | macOS (both allowed) |
| C1-08 | Toggles | `glass-radio` | Toggles (radio button) | One option in a group | no | press, state | `<input type=radio>` | yes | G12, G13 | macOS (both allowed) |
| C1-09 | Toggles | `glass-radio-group` | Toggles (radio group) | Groups radios, one value | no | state | `<fieldset>` | yes | C1-08, G12 | macOS (both allowed) |
| C1-10 | Toggles | `glass-chip` | extra | Small selectable or removable tag | optional | press, state, enter/exit | `<button aria-pressed>` | yes (when selectable) | C1-05 base, C0-03 | all |
| C1-11 | Text input | `glass-text-field` | Text fields | Single line text with clear button | optional (in bars) | state (focus), enter/exit (clear) | `<input>` (text, email, url, tel) | yes | G12, G13, G14, C0-03 | all |
| C1-12 | Text input | `glass-secure-field` | Text fields (secure) | Password entry with reveal | optional (in bars) | state, enter/exit | `<input type=password>` | yes | C1-11 base | all |
| C1-13 | Text input | `glass-number-field` | extra | Number entry with locale format | no | state | `<input type=number>` | yes | C1-11 base, G19 | all |
| C1-14 | Text input | `glass-text-view` | Text views | Multi-line text | no | state (focus) | `<textarea>` | yes | G13, G14 | all |

## Tier 2: Value and special inputs (19)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C2-01 | Value | `glass-slider` | Sliders | Pick a value on a track | yes (thumb on drag) | press, drag, state | `<input type=range>` | yes | G13, G16, C0-01 | iOS, macOS, watchOS, visionOS |
| C2-02 | Value | `glass-stepper` | Steppers | Increment and decrement a value | optional | press, state | `<input type=number>` + buttons | yes | C1-01, G13 | iOS, macOS, visionOS |
| C2-03 | Value | `glass-segmented-control` | Segmented controls | Pick one of 2 to 7 segments (built in S24: `GlassSegmentedBase` in `packages/core/src/bases/segmented-base.ts`; child tag `glass-segment`) | yes | press, state, drag, morph | radio inputs | yes | G12, G13, G16, C0-01 | all |
| C2-04 | Search and text | `glass-search-field` | Search fields | Search input with clear button and tokens (no Cancel text button, S25-e) | optional (yes in bars) | state, enter/exit, morph (expand) | `<input type=search>` | yes | C1-11 base, C0-01 | all |
| C2-05 | Pickers | `glass-picker` | Pickers (wheel) | Scrolling value wheels (built in S27: child `<option>`, one wheel per `<optgroup>`; conventions section 52) | optional | drag, scroll, state | custom (no native wheel) | yes | G13, G16, G12 | iOS, watchOS, visionOS |
| C2-06 | Pickers | `glass-date-picker` | Pickers (date, compact) | Date field that opens a calendar | optional (popup) | enter/exit, state | `<input type=date>` | yes | C2-08, C4-01, G19, G13 | iOS, macOS, visionOS |
| C2-07 | Pickers | `glass-time-picker` | Pickers (time, compact) | Time field with popup | optional (popup) | enter/exit, state | `<input type=time>` | yes | C2-09, C4-01, G19, G13 | iOS, macOS, visionOS |
| C2-08 | Pickers | `glass-calendar` | Pickers (date, inline graphical) | Month calendar to pick a date | no | state, drag (month swipe) | custom (native calendar unstylable) | yes | G19, G12, G13 | iOS, macOS, visionOS |
| C2-09 | Pickers | `glass-date-wheel-picker` | Pickers (date and time, wheels) | Date and time as wheels (built in S27: `mode` `date`, `time`, `date-time`) | optional | drag, scroll, state | custom (wheels) | yes | C2-05 base, G19 | iOS, watchOS, visionOS |
| C2-10 | Pickers | `glass-countdown-picker` | Pickers (countdown timer) | Hours and minutes up to 23:59 (built in S27) | optional | drag, scroll, state | custom (wheels) | yes | C2-05 base | iOS |
| C2-11 | Pickers | `glass-clock-picker` | Pickers (macOS graphical time) | Analogue clock to pick a time | no | drag, state | custom | yes | G16, G13, G19 | macOS |
| C2-12 | Colour and image | `glass-color-well` | Color wells | Swatch that opens a colour picker | no | press, enter/exit | `<button>`, not `<input type=color>` (built in S30: Q18 deviation, S30-d, Safari's Tab skips a colour input; opens our picker in a `glass-popover`; `alpha`, `strings`) | yes | G13, C4-01, C2-13 | iOS, macOS, visionOS |
| C2-13 | Colour and image | `glass-color-picker` | Color wells (picker panel) | Grid, spectrum and sliders panel | optional | drag, state | custom (native has no panel API; built in S30: `view` grid, spectrum or sliders, `alpha`, `strings`; no glass of its own, the popover brings it) | yes | C2-01, C2-03, G13 | iOS, macOS, visionOS |
| C2-14 | Search and text | `glass-combo-box` | Combo boxes | Text field plus suggestion list | optional (list) | enter/exit, state | `<input>` + custom listbox (internal suggestion popup, no manifest entry) | yes | C1-11 base, G15, G12 | macOS |
| C2-15 | Search and text | `glass-token-field` | Token fields | Text turned into removable tokens | no | enter/exit, state | custom (no native token input) | yes | suggestion list of C2-14 (S25-d), C1-10, G13 | macOS |
| C2-16 | Search and text | `glass-digit-entry` | Digit entry views | Fixed digit code or PIN entry (built in S26: one input over drawn cells, `length`, `secure`; `secure-mark`, `change` on completion; conventions section 51) | no | enter/exit | `<input autocomplete=one-time-code>` | yes | G13, G12 | tvOS (all on web) |
| C2-17 | Value | `glass-rating` | Rating indicators | Star rating, edit or `readonly` (built in S24 on native radios in its own shadow root; own keys, no base; `clear="auto \| never"`) | no | press, state | radio inputs | yes | C0-03, G13 | macOS |
| C2-18 | Colour and image | `glass-image-well` | Image wells | Drop or pick an image | no | state (drop target), enter/exit | `<input type=file>` (built in S30: drop, pick, paste, Delete; `file`, `src`, `accept`, `fit`) | yes | G13, G16 | macOS |
| C2-19 | Search and text | `glass-keyboard-accessory` | Virtual keyboards | Glass bar above the OS keyboard (built in S26: top layer, `for`, command `--dismiss`; conventions section 51) | yes | enter/exit (with keyboard) | custom (`visualViewport`) | no | C0-01, G17 | iOS, visionOS |

## Tier 3: Containers and layout (18)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C3-01 | Lists | `glass-list` | Lists and tables | List; style plain, grouped, inset grouped | no | state (selection), enter/exit (rows) | `<ul>` / `role=listbox` | optional (when selectable) | G12, G13, C0-07 | all |
| C3-02 | Lists | `glass-list-section` | Lists and tables (section) | Header, footer, rows group | no | enter/exit | `<li role=group>` | no | C3-01 | all |
| C3-03 | Lists | `glass-list-row` | Lists and tables (row) | Row with leading, trailing, accessory | no | press, state | `<li>` | no | C3-01, C0-12, C0-03 | all |
| C3-04 | Lists | `glass-swipe-actions` | Lists (swipe actions) | Leading and trailing swipe buttons | no | drag, enter/exit | custom (gesture) | no | C3-03, G16, C1-01 | iOS, watchOS |
| C3-05 | Grids | `glass-collection` | Collections | Grid or row of items, reorder (built in S15: child tag `glass-collection-item`; ARIA grid with manual slot rows, reorder by menu, Alt+Arrow and pointer drag, cancelable `glass-reorder`; conventions section 44) | no | enter/exit, drag, morph (reorder) | `role=grid` | optional | G12, G16, C0-07 | all |
| C3-06 | Tables and trees | `glass-table` | Lists and tables (columns) | Sortable, resizable multi-column table | no | state (sort), drag (resize) | `<table>` | optional | C3-01, G12 | macOS (iPad) |
| C3-07 | Tables and trees | `glass-outline-view` | Outline views | Tree table with disclosure | no | state, enter/exit (expand) | `role=treegrid` | optional | C3-06, C0-11 | macOS |
| C3-08 | Tables and trees | `glass-column-view` | Column views | Finder-style column browser (built in S17: data-driven `items`, one `glass-list` per column, `preview` slot; conventions section 49) | no | enter/exit (column slide) | composed listboxes | optional | C3-01, G12 | macOS |
| C3-09 | Tables and trees | `glass-tree` | extra | Single-column tree (no table columns) (built in S17: child tag `glass-tree-item`, nested; conventions section 49) | no | state, enter/exit (expand) | `role=tree` | optional | C3-01 base, C0-11 | all |
| C3-10 | Boxes | `glass-box` | Boxes | Titled group with background | no | none | `<fieldset>` / `<section>` | no | G4 | iOS, macOS |
| C3-11 | Boxes | `glass-disclosure-group` | Disclosure controls (triangle) | Show or hide content with a triangle | no | state, enter/exit (height) | `<details>` | no | C0-11, G7 | iOS, macOS, visionOS |
| C3-12 | Boxes | `glass-disclosure-button` | Disclosure controls (button) | Chevron button that reveals nearby content | no | press, state, enter/exit | `<details>` / `<button aria-expanded>` | no | C0-12, G7 | macOS |
| C3-13 | Boxes | `glass-accordion` | extra | Group of disclosure groups, one open | no | state, enter/exit | `<details name>` | no | C3-11 | all |
| C3-14 | Boxes | `glass-card` | extra | Rounded content container | no | press, enter/exit | `<article>` | no | G4 | all |
| C3-15 | Grids | `glass-carousel` | extra | Horizontal shelf of cards, snap scroll (built in S15: `snap`, `controls` automatic, always or none; conventions section 44) | no | scroll, drag | scroll snap | no | C0-07, G16 | all |
| C3-16 | Content | `glass-web-view` | Web views | Embedded page with load state | no | enter/exit (load), loop | `<iframe>` | no | C6-01 | iOS, macOS, visionOS |
| C3-17 | Content | `glass-chart` (tags per chart type after G29) | Charts / Charting data | Themed accessible animated charts | no | enter/exit (draw), state | custom SVG with D3 maths (D: G29) | no | G29, G4, G7, G14 | all |
| C3-18 | Lists | `glass-form-row` | extra | Label left, control right, help text | no | state (validation) | `<label>` | no | C3-03 base | all |

## Tier 4: Overlays and menus (21)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C4-01 | Popovers and help | `glass-popover` | Popovers | Anchored bubble; sheet in compact | yes | enter/exit, morph | `popover` | no | G15, C0-01 | iOS, macOS, visionOS |
| C4-02 | Menus | `glass-menu` | Menus | Menu with items, sections, submenus | yes | enter/exit, morph (from source), state | `popover` + `role=menu` (built in S10: no sheet, no morph engine yet, see decisions S10-b, S10-i) | no | G15, G12, C0-01 | all |
| C4-03 | Menus | `glass-menu-item` | Menus (item) | Action, toggle or submenu item | no | press, state | `role=menuitem`, `menuitemcheckbox`, `menuitemradio` by `type` (no native element to wrap, Q18; built in S10) | no | C4-02, C0-03, C0-14 | all |
| C4-04 | Menus | `glass-menu-section` | Menus (group) | Group with optional title, icon row | no | none | `role=group` (built in S10; `small` and `medium` layouts are iOS only, S10-h) | no | C4-02 | all |
| C4-05 | Menus | `glass-pull-down-button` | Pull-down buttons | Button that opens an action menu | optional | press, enter/exit | inner `<button commandfor>` + menu (built in S19: extends `GlassMenuButtonBase`; child `glass-menu slot="menu"`; never submits; ArrowDown first item, ArrowUp last; default look `bordered` macOS, `borderless` iOS; native events only; no morph from source in S19 (owner, S19-3): S10-i scale and fade, morph waits on G31) | no | C1-01 base, C4-02 | iOS, macOS, visionOS |
| C4-06 | Menus | `glass-pop-up-button` | Pop-up buttons | Pick one option from a menu | optional | press, enter/exit, state | no native element wrapped (built in S19: Q18 deviation, S19-1; `FormAssociatedMixin(GlassMenuButtonBase)`, radio items, `setFormValue`, `input` then `change` on user choice, name = field label + value; macOS menu opens with the selected item over the button through the point anchor; morph from source waits on G31, owner, S19-3) | yes | C1-01 base, C4-02, G13 | iOS, macOS, visionOS |
| C4-07 | Menus | `glass-context-menu` | Context menus | Right-click or long-press menu | yes | enter/exit, press (preview lift) | `contextmenu` event + menu (built in S19: extends `glass-menu`; `for` and `targets`; `MenuTrigger` helper; setting `contextMenu` `browser` or `apple`; point anchor; disabled items and shortcuts hidden; editable targets keep the native menu; preview lift in `apple` mode: `preview` slot above a dimmed, blurred `::backdrop`, 1.05 `press` lift (owner, S19-6)) | no | C4-02, G16 | all |
| C4-08 | Menus | `glass-edit-menu` | Edit menus | Menu on a text selection | yes | enter/exit | native menu by default; custom on config (built in S19: extends `glass-menu`; global setting `editMenu`, `browser` is inert; `for` or page-wide without it (owner, S19-7); the app supplies every item, no visible enabled item means no menu (owner, S19-8); iOS horizontal bar, macOS menu at the pointer; the iOS Safari callout can show too, known limit (owner, S19-9)) | no | C4-02, G15 | iOS, macOS, visionOS |
| C4-09 | Popovers and help | `glass-tooltip` | Help tags (inside Buttons, Toolbars) | Short hint on hover or focus | no | enter/exit | `popover=hint`, `popover=manual` fallback (own bubble, no `title`) | no | G15 | macOS, iPad, visionOS |
| C4-10 | Popovers and help | `glass-popover-tip` | Offering help (popover tip) | Tip bubble pointing at a control | optional | enter/exit | `popover` | no | C4-01, C1-01 | all |
| C4-11 | Popovers and help | `glass-inline-tip` | Offering help (inline tip) | Tip shown in the content flow | no | enter/exit | `<aside>` | no | C1-01, C0-03 | all |
| C4-12 | Sheets | `glass-sheet` | Sheets | Bottom sheet with detents and grabber | yes | enter/exit, drag, state (detent) | `<dialog>` | no | G15, G16, C0-01 | iOS, macOS, visionOS |
| C4-13 | Sheets | `glass-page-sheet` | Sheets (page sheet) | Large centred sheet in regular width | yes | enter/exit, drag | `<dialog>` | no | C4-12 base | iPadOS, visionOS |
| C4-14 | Sheets | `glass-form-sheet` | Sheets (form sheet) | Small centred sheet in regular width | yes | enter/exit, drag | `<dialog>` | no | C4-12 base | iPadOS, visionOS |
| C4-15 | Sheets | `glass-full-screen-cover` | Sheets (full-screen modal) | Covers the whole screen | no | enter/exit | `<dialog>` | no | C4-12 base | iOS |
| C4-16 | Dialogs | `glass-alert` | Alerts | Title, message, up to 3 buttons, `alert()` helper | yes | enter/exit | `<dialog>` | no | G15, C1-01, C0-01 | all |
| C4-17 | Dialogs | `glass-action-sheet` | Action sheets | Choices; bottom stack or popover | yes | enter/exit | `<dialog>` (built in S21, S21-a to S21-g) | no | C4-12 base, C4-01, C1-01 | iOS, watchOS, visionOS (macOS as alert) |
| C4-18 | Dialogs | `glass-activity-view` | Activity views | Share: Web Share first, own sheet on config | yes | enter/exit | `navigator.share`, else `<dialog>` (built in S21, S21-h to S21-l) | no | C4-12 base, C3-05 | iOS, visionOS (macOS share menu) |
| C4-19 | Panels | `glass-panel` | Panels | Floating movable, resizable panel | no | enter/exit, drag | `<dialog>` non-modal (built in S22, S22-a to S22-j) | no | G15, G16 | macOS |
| C4-20 | Panels | `glass-hud-panel` | Panels (HUD) | Dark translucent panel for media apps | yes | enter/exit, drag | `<dialog>` non-modal (built in S22, S22-f) | no | C4-19 base, C0-01 | macOS |
| C4-21 | Menus | `glass-command-palette` | extra | Spotlight-style search and run commands (built in S31: `glass-list-row` children, `shortcut`, `filter`, `query`; runs by `click` and `close` with `returnValue`; conventions section 55) | yes | enter/exit, state | `<dialog>` + listbox | no | G15, C2-04, C3-01 | all |

## Tier 5: Navigation and app structure (24)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C5-01 | Toolbars | `glass-toolbar` | Toolbars | Top bar with items and overflow | yes | morph, scroll, enter/exit | `role=toolbar` | no | C0-01, C0-02, C0-07, C4-02, G17 | all |
| C5-02 | Toolbars | `glass-bottom-toolbar` | Toolbars (bottom) | Bottom bar of actions | yes | morph, scroll, enter/exit | `role=toolbar` | no | C5-01 base | iOS, visionOS |
| C5-03 | Toolbars | `glass-window-toolbar` | Toolbars (macOS window) | Titlebar toolbar with drag region | yes | morph, state (window inactive) | `role=toolbar` | no | C5-01 base, G17 | macOS, iPadOS |
| C5-04 | Toolbars | `glass-toolbar-group` | Toolbars (item groups) | Groups items into one glass capsule | yes | morph | `role=group` | no | C5-01, C1-04 | all |
| C5-05 | Navigation bar | `glass-nav-bar` | Toolbars (navigation bar) | Title, large title collapse, back button | yes (items) | scroll, enter/exit (title), press | `<header>` with a `role=toolbar` row (built in S33 on `GlassToolbarBase`: `heading`, `large-title` iOS only, `back-button`; S33-a to S33-e) | no | C5-01 base, G18 | iOS, visionOS |
| C5-06 | Navigation bar | `glass-nav-stack` | (implied by navigation bars) | Push/pop container with back swipe | no | enter/exit (push/pop), drag | Navigation API; View Transitions with `view-transition` (built in S33: children named by `data-screen`, `path`, `push()`, `pop()`, native `change`, `back-swipe`; S33-f to S33-l) | no | G18, G16, C5-05 | iOS, macOS, visionOS |
| C5-07 | Tabs | `glass-tab-bar` | Tab bars | Floating tabs, minimise on scroll | yes | state, drag, morph, scroll | `role=tablist` or `<nav>` | no | C0-01, C0-07, G18, C5-08 | iOS, tvOS, visionOS (iPad sidebar-adaptable) |
| C5-08 | Tabs | `glass-tab-bar-item` | Tab bars (item) | Icon, label, badge | no | press, state | `role=tab` / `<a>` | no | C0-03, C0-10 | iOS, tvOS, visionOS |
| C5-09 | Tabs | `glass-search-tab` | Tab bars (search tab) | Tab that expands into search | yes | morph, state | `role=tab` + `<search>` | no | C5-08 base, C2-04 | iOS |
| C5-10 | Tabs | `glass-tab-accessory` | Tab bars (bottom accessory) | Mini player or bar above tab bar | yes | enter/exit, scroll (minimise) | `<section>` | no | C5-07, C0-01 | iOS |
| C5-11 | Sidebar and split | `glass-sidebar` | Sidebars | Floating inset sidebar, collapse, sizes | yes | enter/exit, state, drag (resize) | `<nav>` | no | C3-01, C3-11, C5-13, C0-01 | iPadOS, macOS, visionOS |
| C5-12 | Sidebar and split | `glass-sidebar-item` | Sidebars (row) | Icon, label, badge, drop target | no | press, state | `<a>` / `role=treeitem` | no | C5-11, C3-03 base, C0-10 | iPadOS, macOS, visionOS |
| C5-13 | Sidebar and split | `glass-split-view` | Split views | 2 or 3 columns, collapses to stack | no | enter/exit (column), drag (divider) | custom (grid) | no | G17, G16, G18 | iPadOS, macOS, visionOS |
| C5-14 | Sidebar and split | `glass-split-pane` | Split views (pane) | One column with min/max width | no | enter/exit | `<section>` | no | C5-13 | iPadOS, macOS, visionOS |
| C5-15 | Sidebar and split | `glass-inspector` | Panels / Split views (inspector) | Trailing detail pane | no | enter/exit | `<aside>` | no | C5-14 base | iPadOS, macOS |
| C5-16 | Tabs | `glass-tab-view` | Tab views | In-window tabs over a pane | no | state | `role=tablist` | no | C2-03, C3-10 | macOS, iPadOS |
| C5-17 | Search | `glass-search-bar` | Search fields (placement) / Searching | Search in toolbar or sidebar with suggestions | yes | morph (expand), enter/exit | `<search>` | no | C2-04, C4-01, C5-01 | all |
| C5-18 | Search | `glass-scope-bar` | Search fields (scope bar) | Narrow search to a scope | optional | state | radio inputs | yes | C2-03 base, C5-17 | iOS, macOS |
| C5-19 | Paging and path | `glass-page-control` | Page controls | Dots for pages, scrub | optional | state, drag | `role=tablist` | no | G12, G16 | iOS, tvOS, watchOS, visionOS |
| C5-20 | Paging and path | `glass-page-view` | Page controls (paged view) | Paged scroll with page control | no | drag, scroll | scroll snap | no | C0-07, C5-19 | iOS, tvOS, watchOS, visionOS |
| C5-21 | Paging and path | `glass-path-control` | Path controls | Breadcrumb path with menus | no | press, enter/exit | `<nav>` + `<ol>` | no | C4-02, C0-03 | macOS (also the web breadcrumb) |
| C5-22 | App shells | `glass-settings-view` | Settings (pattern) | iOS grouped lists or macOS pane switcher | no | enter/exit (pane) | composite | no | C3-01, C5-01, C5-06 | iOS, macOS |
| C5-23 | App shells | `glass-tab-app-shell` | Layout (tab app recipe) | Tab bar app with per-tab stacks | no | enter/exit, state | composite | no | C5-07, C5-06, G17 | iOS, visionOS |
| C5-24 | App shells | `glass-split-app-shell` | Layout (sidebar split recipe) | Sidebar, content, detail, inspector | no | enter/exit, state | composite | no | C5-11, C5-13, C5-03, G17 | iPadOS, macOS |

## Tier 6: Status and feedback (11)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C6-01 | Progress | `glass-progress-bar` | Progress indicators (bar) | Linear progress, determinate or not | no | state, loop | `<progress>` | no | G7, G4 | all |
| C6-02 | Progress | `glass-progress-circle` | Progress indicators (circular) | Circular progress, determinate or not | no | state, loop | `<progress>` (visually hidden) + SVG | no | C6-01 base | all |
| C6-03 | Progress | `glass-refresh-control` | Progress indicators (refresh) | Pull to refresh | no | drag, loop, enter/exit | custom (gesture) | no | C0-09, C0-07, G16 | iOS |
| C6-04 | Gauges | `glass-gauge` | Gauges (circular) | Value in a range on a ring | no | state | `<meter>` | no | G7, G4 | iOS, macOS, watchOS, visionOS |
| C6-05 | Gauges | `glass-linear-gauge` | Gauges (linear) | Value in a range on a line | no | state | `<meter>` | no | C6-04 base | iOS, macOS, watchOS, visionOS |
| C6-06 | Gauges | `glass-level-indicator` | Gauges (level indicator) | Capacity, discrete, relevance levels | no | state | `<meter>` | optional (editable) | C6-04 base, G13 | macOS |
| C6-07 | Gauges | `glass-activity-rings` | Activity rings | Move, exercise, stand rings | no | state (ring draw), enter/exit | custom (SVG) | no | G7, G4 | iOS, watchOS |
| C6-08 | Progress | `glass-skeleton` | extra (Loading pattern) | Placeholder while loading | no | loop, enter/exit | `<div aria-busy>` | no | G7 | all |
| C6-09 | Messages | `glass-empty-state` | Feedback pattern (unavailable content) | Explains why nothing is shown | no | enter/exit | `<section>` | no | C0-03, C0-05, C1-01 | all |
| C6-10 | Messages | `glass-toast` | extra (not in HIG) | Short non-blocking message | yes | enter/exit, drag (dismiss) | `popover=manual` + live region | no | G15, G14, C0-01 | all |
| C6-11 | Messages | `glass-banner` | extra | Inline page message (info, warning, error) | no | enter/exit | `<div role=status>` | no | C0-03, C1-02 | all |

## Tier 7: System experiences (16)

In-page look-alike always; the real browser feature too where one exists (D: P10, setting `systemApis`).

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C7-01 | Home screen | `glass-widget` | Widgets | Widget card in all families and modes | yes | enter/exit, state (content change) | `<article>` (built in S46 on `GlassCardBase`; `family` and `rendering-mode` attributes, S46-a to S46-d) | no | C0-01, C0-05, G4 | iOS, macOS, watchOS, visionOS |
| C7-02 | Live Activities | `glass-live-activity` | Live Activities | Lock screen activity card | yes | enter/exit, state | `<article>` | no | C7-01 base, C6-01 | iOS, watchOS |
| C7-03 | Live Activities | `glass-dynamic-island` | Live Activities (Dynamic Island) | Compact, minimal, expanded island | no | morph, enter/exit | custom | no | G7, C7-02 | iOS |
| C7-04 | Notifications | `glass-notification-banner` | Notifications (banner) | Banner that drops in from the top | yes | enter/exit, drag (dismiss), morph (expand) | live region; Web Notifications API too | no | C0-01, G16, G14 | all |
| C7-05 | Notifications | `glass-notification` | Notifications (list item) | Notification in a list or center | yes | enter/exit, drag (dismiss) | `<article>` | no | C7-04 base | all |
| C7-06 | Notifications | `glass-notification-stack` | Notifications (grouped stack) | Stacked group that fans out | yes | morph, enter/exit | `<section>` | no | C7-05 | iOS, macOS |
| C7-07 | System bars | `glass-control-tile` | Controls (Control Center) | Toggle or action tile | yes | press, state | `<button>` | yes (toggle) | C1-05 base, C0-01 | iOS, macOS, watchOS |
| C7-08 | System bars | `glass-snippet` | Snippets | App Intents result card | yes | enter/exit | `<article>` | no | C0-01, C1-01 | iOS, macOS, watchOS, visionOS |
| C7-09 | Home screen | `glass-shortcut-tile` | App Shortcuts | Shortcut tile in Spotlight style | optional | press | `<button>` (built in S46: on `GlassButtonBase`, `type` defaults to `button`, no value, S46-j, S46-k) | no | C1-01 base, C0-03 | iOS, macOS, watchOS |
| C7-10 | System bars | `glass-status-bar` | Status bars | Mock iOS status bar | no | state | custom | no | G17, C0-03 | iOS |
| C7-11 | System bars | `glass-home-indicator` | Status bars / Layout (home indicator) | Mock home indicator bar | no | state | custom | no | G17 | iOS |
| C7-12 | Home screen | `glass-quick-actions` | Home Screen quick actions | App icon long-press menu; PWA `shortcuts` too | yes | enter/exit, press | menu (built in S46: extends `glass-menu`; trigger by `for`; long press helper `interaction/long-press.ts`; at most 4 items; manifest `shortcuts` behind `systemApis`; S46-i, S46-l to S46-q) | no | C4-02, C7-13 | iOS |
| C7-13 | Home screen | `glass-app-icon` | App icons (foundation) | Icon tile: default, dark, clear, tinted | optional | press, state | `<img>` (built in S46: `appearance` default, dark, clear, tinted; `size`; optional `label`, S46-e to S46-h) | no | C0-01, G4 | all |
| C7-14 | Watch and TV | `glass-complication` | Complications | Circular, corner, rectangular, inline | no | state | custom | no | C6-04, C0-05 | watchOS |
| C7-15 | Watch and TV | `glass-watch-face` | Watch faces | Face with complication slots | no | state | custom | no | C7-14 | watchOS |
| C7-16 | Watch and TV | `glass-top-shelf` | Top shelf | tvOS top shelf banner and row | no | state (focus), scroll | custom | no | C9-01, G28 | tvOS |

## Tier 8: Desktop and window chrome (4)

HIG says avoid fake window UI; Q2 still puts it in scope. Opt-in only.

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C8-01 | Desktop | `glass-window` | Windows | Frame, title bar, body, bottom bar, key/inactive states | yes (toolbar) | enter/exit, state | `<section>` | no | C5-03, C8-02, G17 | macOS, iPadOS |
| C8-02 | Desktop | `glass-window-controls` | Windows (traffic lights) | Close, minimise, zoom; or Electron/Tauri inset slot | no | press, state (hover glyphs) | `<button>` x3 | no | C1-01 base, G17 | macOS, iPadOS |
| C8-03 | Desktop | `glass-menu-bar` | The menu bar | In-window menu bar and extras | yes | enter/exit, state | `role=menubar` | no | C4-02, G12 | macOS |
| C8-04 | Desktop | `glass-dock` | Dock menus | Dock with magnify, bounce, dock menu | yes | press, morph (magnify), loop (bounce) | `<nav>` | no | C7-13, C4-02, C0-01 | macOS |

## Tier 9: tvOS, watchOS and visionOS patterns (9)

| ID | Group | Tag | HIG name | Purpose | Glass | Anim | Native | Form | Depends | Plat |
|---|---|---|---|---|---|---|---|---|---|---|
| C9-01 | Lockups | `glass-card-lockup` | Lockups (card) | Focusable card with image and text | no | state (focus lift), press | `<a>` / `<button>` | no | G28, C9-06 | tvOS |
| C9-02 | Lockups | `glass-poster-lockup` | Lockups (poster) | Tall poster with title below | no | state (focus lift), press | `<a>` / `<button>` | no | C9-01 base | tvOS |
| C9-03 | Lockups | `glass-caption-button` | Lockups (caption button) | Button with caption under it | no | state (focus lift), press | `<button>` | no | C9-01 base | tvOS |
| C9-04 | Lockups | `glass-monogram` | Lockups (monogram) | Person initials or photo, focusable | no | state (focus lift) | `<button>` | no | C9-01 base, C0-13 base | tvOS |
| C9-05 | TV | `glass-tv-keyboard` | Virtual keyboards (tvOS) | On-screen keyboard for remote input | optional | state (focus), press | custom (no OS keyboard on TV web) | yes | G28, G13 | tvOS |
| C9-06 | TV | `glass-layered-image` | Images (tvOS layered) | Parallax image on focus | no | state, drag (tilt) | `<img>` layers | no | G28, G7 | tvOS, visionOS |
| C9-07 | TV | `glass-player-controls` | Playing video / Live-viewing apps | Transport bar, scrubber, info panel | yes | enter/exit, drag (scrub), state | `<video>` controls replaced | no | C2-01, C0-01, C1-01 | all |
| C9-08 | Vision | `glass-ornament` | Ornaments | Floating bar attached to a window edge | yes | enter/exit, state (hover) | `role=toolbar` | no | C5-01 base, C0-01 | visionOS |
| C9-09 | Vision | `glass-vision-window` | Windows (visionOS) | Glass window with grabber and close dot | yes | enter/exit, drag (move) | `<section>` | no | C8-01 base, C0-01 | visionOS |

## B5. Shared base classes (D: P14)

Variants are separate tags; these rows share code through one base.

| Base | Rows |
|---|---|
| Icon base | C0-03, C0-04 (and future icon set wrappers) |
| Disclosure glyph base | C0-11, C0-12 |
| Avatar base | C0-13, C9-04 |
| Button base (C4-05 and C4-06 use the look base through the Menu button base below) | C1-01, C1-02, C1-05, C1-10, C4-05, C4-06, C7-07, C7-09, C8-02 |
| Menu button base (`packages/core/src/bases/menu-button-base.ts`, `GlassMenuButtonBase extends GlassButtonLookBase`; menu wiring, `open` state, indicator, APG Menu button keys; hooks `indicatorIcon`, `renderLabel`, `itemToFocus`, `defaultVariant`, `findMenu`). Built in S19. | C4-05, C4-06 |
| Text input base | C1-11, C1-12, C1-13, C2-04, C2-14 |
| Toggle input base | C1-06, C1-07, C1-08 |
| Wheel base (`packages/core/src/bases/wheel-base.ts`, `GlassWheelBase`; a subclass gives `wheels()` and `selectRow()`). Built in S27. | C2-05, C2-09, C2-10 |
| Date base (Intl, min/max, value format). Built in S27: `DateValueMixin` and the class `GlassDateBase` in `packages/core/src/bases/date-base.ts`, maths in `src/locale/date-value.ts`; hooks `dateKind`, `clampsDate`, `emptyDate()`. | C2-06, C2-07, C2-08, C2-09, C2-10, C2-11 |
| Segmented base | C2-03, C5-18. Built in S24: `GlassSegmentedBase` in `packages/core/src/bases/segmented-base.ts` (radios in its own shadow root, manual slot assignment, thumb and drag); segments are child `glass-segment` elements (`components/segment/`, S24-a), reused by C5-16 and C5-18. |
| List base | C3-01, C3-09, C5-11 |
| Row base (`packages/core/src/bases/row-base.ts`, `GlassRowBase`). Built in S13 for C3-03; S14 adds the `swipe-actions` slot (behind the row box, with the internal `_setSwipeOffset` hook) for C3-04 `glass-swipe-actions` (a child element of the row, not a row) and C3-18 `glass-form-row` extends it. S17: `glass-tree-item`, the child tag of C3-09, extends it. | C3-03, C3-09, C3-18, C5-12 |
| Table base (`packages/core/src/bases/table-base.ts`, `GlassTableCore` and `GlassTableBase`; columns, sort, resize, selection, form value). Built in S16: `glass-table` (C3-06) and `glass-outline-view` (C3-07, adds `children` and `expandedIds`). | C3-06, C3-07 |
| Disclosure base | C3-11, C3-12, C3-13 |
| Popover base (G15) (`packages/core/src/bases/popover-base.ts`; statics `popoverMode`, `forcePopoverMode`, `sheetInCompact`, `arrow`, `glass`, `defaultGlassLevel`, `dependencies`, `motion`). Users built so far: C4-01 (S09), C4-02 (S10), and through `GlassMenu` C4-07, C4-08 (S19). Point anchor (S19): `showPopoverAt(at, { source })` opens at a viewport point or rectangle (context and edit menu, macOS pop-up button). | C4-01, C4-02, C4-09, C4-10 |
| Dialog base (G15) | C4-12 to C4-20. Layer in G15b (`ModalController`). Built in S11: `GlassDialogBase` in `bases/dialog-base.ts` (open, closedby, returnValue, show, close, requestClose, commands, label wiring, `exitMotion` hook); `glass-sheet` is the first user. Built in S12: `glass-alert` (C4-16, `components/alert/`) is the second user (`alertdialog`, label and description from the heading and message) and the `alert()` / `glassAlert` helper; see conventions section 44. Built in S20: `glass-page-sheet` (C4-13) and `glass-form-sheet` (C4-14) extend `GlassSheet` (static `card`, protected `usesCard()`: a centred card in a regular width, the bottom sheet in compact width) and `glass-full-screen-cover` (C4-15) extends `GlassDialogBase` directly (opaque, no glass, no drag); see conventions section 50. S31: `glass-command-palette` (C4-21) extends it too, not the Popover base (D: S31-a). |
| Anchored dialog base (`packages/core/src/bases/anchored-dialog-base.ts`, `GlassAnchoredDialogBase`, extends the Dialog base; hooks `resolvePlacement()`, `drawsTail()`). Built in S21: a modal dialog at the bottom edge, at its source with an arrow, or in the middle; see conventions section 48. | C4-17, C4-18 |
| Panel base (`packages/core/src/bases/panel-base.ts`, `GlassPanelBase`, extends the Dialog base; hook `renderSurface()`). Built in S22: a dialog that is never modal, with a title bar, moving, resizing and an order of panels; see conventions section 54. | C4-19, C4-20 |
| Tab item base | C5-08, C5-09. Built in S34: `GlassTabItemBase` in `packages/core/src/bases/tab-item-base.ts`; `glass-search-tab` (S35) extends it and adds the expanded state (D: S35-l). C5-16 `glass-tab-view` does not use `GlassSegmentedBase`: it reuses `glass-segment` and the segmented styles (D: S35-i). |
| Toolbar base (`packages/core/src/bases/toolbar-base.ts`, `GlassToolbarBase`, extends `GlassEffectGroup`; hooks `scrollEdge`, `renderTitle()`, `renderLeadingItems()` with `ownLeadingItems`, `renderRow()`, `defaultScroller()`, and the `static styles` of each bar). Users built so far: C5-01, C5-02, C5-03 (S32), C5-05 (S33); C5-04 `glass-toolbar-group` extends the button group (C1-04), not this base. | C5-01, C5-02, C5-03, C5-05, C9-08 |
| Pane base | C5-14, C5-15 |
| App shell base | C5-23, C5-24 |
| Progress base | C6-01, C6-02 |
| Gauge base | C6-04, C6-05, C6-06 |
| Message base | C6-10, C6-11, C7-04, C7-05 |
| Card base | C7-01, C7-02, C7-08. Built in S46: `GlassCardBase` in `bases/card-base.ts` (article, glass surface layer, label wiring, padding and radius tokens, `enter`/`exit`/`state` motion, `crossFade()`); `glass-widget` is the first user. |
| Lockup base | C9-01 to C9-04 |
| Window base | C8-01, C9-09 |

What stays an attribute (not a variant): style, role, size, colour, list style, widget or complication family, `readonly`, native input `type` for text, email, url, tel. Rule: a variant with different behaviour or structure gets its own tag; a look-only variant stays an attribute (D: P16).

## Counts

| Tier | Name | Components | Of which extra |
|---|---|---|---|
| 0 | Primitives | 14 | 4 |
| 1 | Core controls | 14 | 3 |
| 2 | Value and special inputs | 19 | 0 |
| 3 | Containers and layout | 18 | 5 |
| 4 | Overlays and menus | 21 | 1 |
| 5 | Navigation and app structure | 24 | 0 |
| 6 | Status and feedback | 11 | 3 |
| 7 | System experiences | 16 | 0 |
| 8 | Desktop and window chrome | 4 | 0 |
| 9 | tvOS, watchOS, visionOS | 9 | 0 |
| | **Total** | **150** | **16** |

C5-06 `glass-nav-stack` is implied by navigation bars, not its own HIG page.

## Coverage check

Cross-checked against doc 05 s5b and doc 06 s0.1 (all HIG component, system experience and pattern pages).

### Skipped by decision

| HIG item | Why |
|---|---|
| Sign in with Apple, Apple Pay, Add to Apple Wallet and other Apple service buttons | Skipped by decision P9 (narrows Q2) |

### Split into separate tags (D: P14)

| HIG item | Tags |
|---|---|
| Buttons | C1-01 button, C1-02 icon button |
| Text fields | C1-11 text field, C1-12 secure field |
| Pickers incl. date pickers (no own page) | C2-05, C2-06, C2-07, C2-08, C2-09, C2-10, C2-11 |
| Disclosure controls | C0-11, C0-12 glyphs; C3-11 group, C3-12 button |
| Sheets | C4-12, C4-13, C4-14, C4-15 |
| Panels | C4-19, C4-20 |
| Offering help (tips) | C4-10, C4-11 |
| Toolbars | C5-01, C5-02, C5-03, C5-04, C5-05 (navigation bars) |
| Tab bars | C5-07, C5-08, C5-09, C5-10 |
| Search fields | C2-04, C5-17, C5-18 (scope bar) |
| Progress indicators | C0-09, C6-01, C6-02, C6-03 |
| Gauges | C6-04, C6-05, C6-06 |
| Notifications | C7-04, C7-05, C7-06 |
| Status bars | C7-10, C7-11 |
| Lockups | C9-01, C9-02, C9-03, C9-04 |
| Windows | C8-01, C9-09 |
| App shell recipes | C5-23, C5-24 |

### Merged or handled without a new tag

| HIG item | Where | How |
|---|---|---|
| Toolbar button items | C1-01 / C1-02 inside C5-04 | placement |
| Inspectors (no own page) | C5-15 | own tag |
| Tooltips (no own page) | C4-09 | own tag |
| Window bottom bar | C8-01 | slot |
| Dock menus | C8-04 | uses C4-02 |
| Scroll edge effect | C0-07 | `edge-effect` attribute (appearance) |
| Virtual keyboards (OS keyboard) | C2-19; TV keyboard C9-05 | split by platform |
| Digit entry and web OTP | C2-16 | one tag, same behaviour |
| tvOS and visionOS tab bars | C5-07 | `platform` setting |
| watchOS list styles, vertical paging | C3-01, C5-20 | appearance attributes |
| tvOS focused row, visionOS hover effect | G12, G28 | groundwork |
| Rating indicator read-only | C2-17 | native `readonly` |
| Charting data (pattern) | C3-17 | same component, custom SVG with D3 maths (D: G29) |

### Patterns with no own component

| Pattern | Covered by |
|---|---|
| Drag and drop, haptics | G16, G3 setting |
| Undo and redo, launching (restore state) | G18 |
| Modality | G15 modal manager |
| Going full screen, multitasking | G17 |
| Entering data, managing accounts, onboarding | C3-18, C3-03, C5-20, recipes |
| Searching | C5-17, C4-21 |
| Collaboration and sharing | C4-18 |
| Managing notifications | C7-04 to C7-06 + list rows |
| Playing audio, playing video, live viewing | C9-07 |
| Workouts | C6-07 + C6-04 recipe |
| File management, printing, ratings and reviews | OS / shell APIs; no UI to mimic beyond sheets and alerts |
| visionOS volumes and immersive spaces | 3D app content, no UI element of its own |

---

# Build order (D: P7)

Tier numbers follow the HIG grouping; build order follows dependencies.

| Step | Build | Why this order |
|---|---|---|
| 1 | G1 to G23 | Foundations first |
| 2 | G24 pilot (C0-01, C0-03, C0-09, C1-01, C1-06) | Proves groundwork end to end |
| 3 | G25, G26 wrappers | Generated, so cheap once the pilot exists; regenerate per release |
| 4 | Rest of tier 0, tier 1 | Everything else builds on them |
| 5 | Tier 4 base (C4-01, C4-02, C4-12, C4-16) | Tier 2 pickers and pop-ups need popover and menu |
| 6 | Tier 3 (not C3-17), rest of tier 4 | Lists and overlays for real apps |
| 7 | Tier 2 | Value inputs |
| 8 | Tier 5, then tier 6 | App shells need lists, overlays, inputs |
| 9 | G29 research, then C3-17 charts | Chart approach confirmed: D3 hybrid, own Lit + SVG (D: G29, closes P12); C3-17 can start once G4, G7, G14 are done |
| 10 | G27, tier 7, tier 8 | Desktop and system look-alikes |
| 11 | G28, tier 9 | TV, watch, vision |
| Any time after S19 | G31 glass morph engine | Finishes the open morph line of the S19 menu buttons; needs only groundwork and S01 |

---

# Decided

Owner answers of 2026-12-14 are rows **P1 to P18** in [../decisions.md](../decisions.md): config order, `<glass-config>` areas, automatic platform, CSS default, Lit, native events, build order, extras, no Apple service buttons, system experiences, gestures on, chart research, accent on three levels, separate tags, settings split with icon wrappers and glass levels, the tag-versus-attribute rule (P16), the start list of custom events (P17), and all 12 proposed extras kept (P18).

# Still open

| Item | What is open | Where |
|---|---|---|
| Older proposals | Q17 (marked **U:** in this plan; Q8 and glass over glass are decided, G10-b / G10-c) | open-questions.md "To be confirmed" |
