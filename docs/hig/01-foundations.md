# HIG Foundations (color, dark mode, layout, materials, accessibility, RTL, branding)

Scope: not motion, typography, icons (other docs). Researched 2026-12-13. Fact-checked 2026-12-13 against the primary sources (see "Verification log" at the end).

## Source legend

| Tag | Meaning |
|---|---|
| **[A]** | Apple documented. Printed on the HIG page (text, table, or image alt text in the page JSON). |
| **[S]** | Measured / secondary. Not printed by Apple for iOS 26. Source URL given. Re-verify before shipping. |
| **[D]** | Derived by us (formula or web mapping). Not a source claim. |

### Row status (added by the fact-check)

| Status | Meaning |
|---|---|
| **verified (URL)** | Compared value by value against the primary source on 2026-12-13. |
| **secondary (URL)** | Only a third-party dump or measurement backs it. Not printed by Apple. |
| **unverified, needs measurement** | No source found. Do not treat as fact. Measure on a real device or in Apple's design kit. |

Known gap: the current Apple UI kits (https://developer.apple.com/design/resources/) are iOS 27 / iPadOS 27 / macOS 27. No iOS 26 or macOS 26 UI kit is listed any more. See Open question 14.

Source URLs (HIG JSON, same slug as the page):
`https://developer.apple.com/tutorials/data/design/human-interface-guidelines/{color,dark-mode,layout,materials,accessibility,right-to-left,branding}.json`
Human pages: `https://developer.apple.com/design/human-interface-guidelines/{slug}`.
Liquid Glass adoption: `https://developer.apple.com/tutorials/data/documentation/technologyoverviews/adopting-liquid-glass.json`.

Apple's own warning **[A]** (color page): do not hard-code system color values. They may change per release. Treat our tokens as an approximation layer.

---

## 1. Color

### Summary
- System colors adapt per appearance (light/dark) and per Increase Contrast. Four variants each: default light, default dark, increased-contrast light, increased-contrast dark.
- Semantic (dynamic) colors are named by purpose: labels, fills, separators, backgrounds. Never reuse one for another role (no `label` as a background).
- Custom colors must ship light + dark + increased-contrast variants, even if the product is single-appearance (Liquid Glass adapts to them).
- Do not rely on color alone for meaning. Use a shape, label or glyph as well.
- On Liquid Glass: no inherent color, it takes the color of what is behind it. Tint sparingly (primary action background, status). Color the background, not the symbol, for primary actions.
- Accent color use should be judicious (see Branding).
- Wide color: Display P3 on capable displays, sRGB fallback.

### 1a. System accent colors, sRGB 0-255 **[A]** (color page, image alt text, updated June 2025 for iOS 26)

Status: **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/color.json)**. All 48 values (12 colors x light, dark, increased-contrast light, increased-contrast dark) match the swatch alt text (`R-r,G-g,B-b`) character by character on 2026-12-13. The swatch PNGs themselves could not be fetched, so pixel values are not checked; alt text is the only printed source. HIG change log: "June 9, 2025: Updated system color values"; later entry "December 16, 2025: Updated guidance for Liquid Glass" (no value change noted).
Platform scope: the HIG prints one unified set (SwiftUI `Color.red` etc.). It prints no separate macOS, tvOS or watchOS values. visionOS: "uses the default dark color values" (verified). So macOS 26 system color RGB values are **unverified, needs measurement**.

| Name | Light | Dark | Light, Incr. contrast | Dark, Incr. contrast |
|---|---|---|---|---|
| red | 255,56,60 | 255,66,69 | 233,21,45 | 255,97,101 |
| orange | 255,141,40 | 255,146,48 | 197,83,0 | 255,160,86 |
| yellow | 255,204,0 | 255,214,0 | 161,106,0 | 254,223,67 |
| green | 52,199,89 | 48,209,88 | 0,137,50 | 74,217,104 |
| mint | 0,200,179 | 0,218,195 | 0,133,117 | 84,223,203 |
| teal | 0,195,208 | 0,210,224 | 0,129,152 | 59,221,236 |
| cyan | 0,192,232 | 60,211,254 | 0,126,174 | 109,217,255 |
| blue | 0,136,255 | 0,145,255 | 30,110,244 | 92,184,255 |
| indigo | 97,85,245 | 109,124,255 | 86,74,222 | 167,170,255 |
| purple | 203,48,224 | 219,52,242 | 176,47,194 | 234,141,255 |
| pink | 255,45,85 | 255,55,95 | 231,18,77 | 255,138,196 |
| brown | 172,127,94 | 183,138,102 | 149,109,81 | 219,166,121 |

visionOS uses the dark default values (verified, color.json). Note: these differ from the iOS 13-18 values (e.g. blue was 0,122,255 / 10,132,255). The old blue values are **unverified** (the HIG page no longer prints them; 0,122,255 is only seen as light `link` in the secondary dump in 1c). Use the table above for the iOS 26 look.

### 1b. System grays (UIKit systemGray..6) **[A]** (same page)

Status: **verified (color.json, section "iOS, iPadOS system gray colors")**. All 24 values match (6 grays x 4 variants). The page prints these as the UIKit set and notes the SwiftUI equivalent of `systemGray` is `Color.gray`; the HIG change log (Feb 2, 2024) says UIKit and SwiftUI grays were distinguished, so the SwiftUI gray value is not in this table (open question 16).

| Name | Light | Dark | Light, Incr. contrast | Dark, Incr. contrast |
|---|---|---|---|---|
| gray | 142,142,147 | 142,142,147 | 108,108,112 | 174,174,178 |
| gray2 | 174,174,178 | 99,99,102 | 142,142,147 | 124,124,128 |
| gray3 | 199,199,204 | 72,72,74 | 174,174,178 | 84,84,86 |
| gray4 | 209,209,214 | 58,58,60 | 188,188,192 | 68,68,70 |
| gray5 | 229,229,234 | 44,44,46 | 216,216,220 | 54,54,56 |
| gray6 | 242,242,247 | 28,28,30 | 235,235,240 | 36,36,38 |

### 1c. Semantic foreground colors (iOS) **[S]**
Names/roles are **[A]** (color page; the role text and UIKit API names verified in color.json). Numeric values: iOS 13 era, https://noahgilmore.com/blog/dark-mode-uicolor-compatibility/ (extracted from UIColor).
Status: **secondary** for all numbers, **not known to be current for iOS 26**. Re-fetched 2026-12-13: Noah Gilmore's values match this table exactly (page undated beyond 2019, no iOS version stated). Cross-checks: https://gist.github.com/CreatureSurvive/1788cd3d2587886ff70344e716c5af53 (created 2022-03-21, no iOS version; has label, secondary, tertiary, quaternary, placeholder, separator, opaqueSeparator, backgrounds, no fills, no link) and https://swiftuicolors.com/ios-colors (light values only, no version, no date). Those three agree with each other, but they are all iOS 13-era, not independent of the same UIColor values. UIKit docs JSON (https://developer.apple.com/tutorials/data/documentation/uikit/uicolor/label.json etc.) prints no numeric values. Alpha bytes: .30 = 0x4C (0.298), .29 = 0x4A, .60 = 0x99, .18 = 0x2E, .36 = 0x5C. Increased-contrast variants: **unverified, needs measurement**. `link` light 0,122,255 / dark 9,132,255: Noah Gilmore only; note it differs from the iOS 26 `blue` in 1a (0,136,255), so `link` for iOS 26 is **unverified, needs measurement**.

| Token | Role **[A]** | Light | Dark |
|---|---|---|---|
| label | primary text | #000 | #fff |
| secondaryLabel | secondary text | rgba(60,60,67,.60) | rgba(235,235,245,.60) |
| tertiaryLabel | tertiary text | rgba(60,60,67,.30) | rgba(235,235,245,.30) |
| quaternaryLabel | watermark-like | rgba(60,60,67,.18) | rgba(235,235,245,.18) |
| placeholderText | placeholder | rgba(60,60,67,.30) | rgba(235,235,245,.30) |
| separator | translucent divider | rgba(60,60,67,.29) | rgba(84,84,88,.60) |
| opaqueSeparator | opaque divider | #c6c6c8 | #38383a |
| link | link text | #007aff | #0984ff |

### 1d. Fill colors (controls, tracks, wells) **[S]** (same source)
Status: **secondary (https://noahgilmore.com/blog/dark-mode-uicolor-compatibility/)**, all 8 values match that page; light values also match https://swiftuicolors.com/ios-colors (0.157, 0.118, 0.078 = same alphas). No second source for the dark fills found. iOS 26 values: **unverified, needs measurement**.

| Token | Light | Dark |
|---|---|---|
| systemFill | rgba(120,120,128,.20) | rgba(120,120,128,.36) |
| secondarySystemFill | rgba(120,120,128,.16) | rgba(120,120,128,.32) |
| tertiarySystemFill | rgba(118,118,128,.12) | rgba(118,118,128,.24) |
| quaternarySystemFill | rgba(116,116,128,.08) | rgba(118,118,128,.18) |

### 1e. Background tiers (iOS) **[S]** (same source; hierarchy rule is **[A]**: primary = overall view, secondary = grouped content, tertiary = content inside secondary)

| Token | Light | Dark base | Dark elevated (see Dark Mode) |
|---|---|---|---|
| systemBackground | #fff | #000 | #1c1c1e |
| secondarySystemBackground | #f2f2f7 | #1c1c1e | #2c2c2e |
| tertiarySystemBackground | #fff | #2c2c2e | #3a3a3c |
| systemGroupedBackground | #f2f2f7 | #000 | #1c1c1e |
| secondarySystemGroupedBackground | #fff | #1c1c1e | #2c2c2e |
| tertiarySystemGroupedBackground | #f2f2f7 | #2c2c2e | #3a3a3c |

Status of the table: light and "Dark base" columns **secondary** (Noah Gilmore and the CreatureSurvive gist agree on all 12 light/dark-base values; the gist lists tertiarySystemBackground twice with conflicting rows, Noah and swiftuicolors agree with the table above). The "Dark elevated" column is **unverified, needs measurement**: CORRECTION, the earlier note citing the Apple Design Resources page and Noah Gilmore was wrong; neither prints elevated values (Noah lists base only, the Design Resources page has no values). Only one weak secondary hint exists: https://github.com/margelo/nitro-ui/issues/895 says systemGroupedBackground is #000000 base and #1C1C1E elevated. The other elevated values (#2c2c2e, #3a3a3c, etc.) have no source. The base/elevated mechanism itself is **verified** (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/dark-mode.json); the HIG prints no values.
Use the grouped set for grouped lists/forms, the plain set otherwise **[A]**.

### 1f. macOS dynamic colors **[A]** (names and roles only; RGB not printed)
Status: names **verified** (all names below are in the color.json AppKit table); behavior notes verified; RGB: **unverified, needs measurement**.
Notable: controlAccentColor (user accent, default multicolor), labelColor family, separatorColor, textBackgroundColor, windowBackgroundColor, underPageBackgroundColor, selectedContentBackgroundColor, unemphasizedSelectedContentBackgroundColor (non-key window), keyboardFocusIndicatorColor, gridColor, alternatingContentBackgroundColors, controlBackgroundColor, controlColor, headerTextColor.
Behavior to mimic: selection color changes in non-key windows (unemphasized). User accent color replaces app accent only when their setting is not multicolor.

### Web adoption
- Tokens in three layers: primitives (`--hig-red`), semantic (`--hig-label`, `--hig-fill`, `--hig-bg`), component (`--hig-button-bg`). Components consume only semantic/component tokens.
- Support, checked 2026-12-13 (MDN browser-compat-data 8.1.13, https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark): `light-dark()` Chrome/Edge 123, Firefox 120, Safari 17.5; `color-scheme` Chrome 81, Firefox 96, Safari 13; `prefers-contrast` Chrome 96, Firefox 101, Safari 14.1; `color-gamut` Chrome 58, Firefox 110, Safari 10; `color-mix()` Chrome 111, Firefox 113, Safari 16.2. All **verified (MDN BCD)**.
- `:host { color-scheme: light dark; }` and `light-dark()` for light/dark pairs: `--hig-red: light-dark(rgb(255 56 60), rgb(255 66 69));`
- Increase Contrast: override the same tokens inside `@media (prefers-contrast: more) { ... }`. Combine with dark via `@media (prefers-color-scheme: dark) and (prefers-contrast: more)`. `light-dark()` has only two states, so contrast needs a second layer.
- Custom properties pierce shadow DOM. Theme API = custom properties only; no theme class needed. Forced override via `color-scheme` on the host or an ancestor.
- Use `rgb(r g b / a)` for alpha tokens (labels, fills, separators). Prefer `color-mix()` only for derived states (hover, pressed), not for system values.
- Display P3: `@media (color-gamut: p3)` with `color(display-p3 r g b)` overrides. Needs the P3 value of each color (not printed by Apple; to derive). sRGB table above is the fallback.
- Accent: one public `--hig-accent` (default `--hig-blue`). Support a user override via CSS only. `accent-color` property for native inputs (Chrome 93, Firefox 92, Safari 26.2 per MDN BCD 8.1.13; before Safari 26.2 it is unsupported). macOS-style multicolor accent is not detectable on the web.
- `forced-colors: active` (Windows High Contrast): fall back to system keywords (`CanvasText`, `Canvas`, `LinkText`, `ButtonText`, `Highlight`). Outside the HIG, but needed for real a11y. **[D]**
- Do not use color alone for state: pair with icon/label.

---

## 2. Dark Mode

### Summary (apple: dark-mode page)
- iOS, iPadOS, macOS, tvOS have it. visionOS and watchOS do not.
- Respect the system setting. No in-app appearance toggle **[A]**. It may switch while the app runs (Auto).
- Dark palette is not a pure inversion: dimmer backgrounds, brighter foregrounds, some colors not inverted.
- Two background levels: base (dimmer) and elevated (brighter) to show layering (popover, sheet, multi-window, split-screen). Use system backgrounds so this happens automatically.
- Contrast: minimum 4.5:1; aim for 7:1 for custom colors, especially small text **[A]**.
- Test Dark + Increase Contrast + Reduce Transparency, separately and together. Dark text can lose contrast on dark.
- Soften pure-white image backgrounds in dark. Provide dark variants of icons/illustrations where needed.
- Dark-only is acceptable for immersive media apps.
- macOS desktop tinting (graphite accent): windows pick up wallpaper color. Neutral-state custom components should keep some transparency.

| Item | Value | Tag |
|---|---|---|
| Min text contrast (dark mode guide) | 4.5:1 | A |
| Recommended contrast, custom colors | 7:1 | A |
| Base vs elevated backgrounds | see table 1e | S (mechanism verified; elevated values unverified, needs measurement) |
| App-specific appearance setting | avoid | A |

Status: Summary bullets above **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/dark-mode.json)**, including 4.5:1 minimum and 7:1 target, no app-specific appearance setting, base/elevated, desktop tinting, and Dark Mode only in iOS, iPadOS, macOS, tvOS. Detail: the page says "no lower than 4.5:1" and "strive for 7:1, especially in small text" for custom colors.

### Web adoption
- `color-scheme: light dark` on `:host` and respect `prefers-color-scheme`. Offer an optional attribute/`color-scheme` override for the demo/docs site only, not as a product feature.
- Elevation: a `--hig-elevation` custom property or a `[elevated]` attribute set by overlays (dialog, popover, sheet) that remaps the background tokens to elevated values in dark. Nested components inherit via the cascade.
- Images: `<picture>` with `media="(prefers-color-scheme: dark)"`; CORRECTED: `light-dark()` with image values (`url()`, gradients) is now in MDN BCD 8.1.13 as Chrome 150, Firefox 150, Safari 27 (https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark). The doc previously said colors only. Whether those versions are stable releases today was not checked beyond BCD; keep `<picture>` / two classes as the fallback. **secondary (BCD)**.
- Avoid `filter: invert()`. Use real dark tokens.
- `meta name="color-scheme"` and `theme-color` are page-level, outside the components. Document them.
- Test matrix: {light, dark} x {normal, more contrast} x {transparency normal, reduced}.

---

## 3. Layout

### Summary
- Place the most important content at top/leading. Align, group, indent for hierarchy. Progressive disclosure.
- Controls live in a distinct Liquid Glass layer above content. Do not put an opaque backing behind controls; use the scroll edge effect to keep legibility. Extend full-screen backgrounds under bars/sidebars. A "background extension" (mirrored + blurred image) fills under sidebars.
- Adapt by size class (compact/regular, horizontal/vertical), not by device model or orientation. Keep functionality the same across classes; change density (tab bar -> sidebar).
- Respect safe areas and layout guides (margins, readable width).
- Corners: concentric. Child shapes nest in parent with matching center. Controls follow hardware curvature (rounder). Sheets, windows and list sections have larger radii in iOS 26 **[A]** (adopting-liquid-glass); the exact radii are not printed.
- Lists/tables/forms: larger row height and padding in iOS 26 **[A]**.
- Text must reflow at large Dynamic Type sizes: stack horizontally adjacent items, grow rows.
- tvOS: 60 pt top/bottom, 80 pt sides safe inset; grid content widths 160-860 pt with 40 pt horizontal gap and >=100 pt vertical gap **[A]**. visionOS: control centers >= 60 pt apart, max 3 glyph buttons or 2 text buttons in a row **[A]**. (Mostly out of scope for web.)
- Status: all Summary bullets **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/layout.json)** except where noted. tvOS 60/80 pt, grid widths (860, 560, 410, 320, 260, 217, 184, 160 pt, all 40 pt horizontal, 100 pt vertical), visionOS 60 pt and 3 glyph / 2 text buttons confirmed. Concentric corners, "rounder controls", larger sheet corner radius, larger row height/padding and larger section radius are **verified** but come from https://developer.apple.com/tutorials/data/documentation/technologyoverviews/adopting-liquid-glass.json (the layout page does not contain them). The layout page does not print iOS margins, corner radii or bar heights. The layout page change log has a newer entry (Sep 9, 2026, "Updated guidance to reflect current best practices") than this doc assumed; every number on the page was re-checked on 2026-12-13 and none differ from the above (the Sep 2026 diff itself was not identified).

### 3a. Hit targets **[A]** (accessibility page)
Status: **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json)**. All 10 values match the table; spacing (12 pt bezeled / 24 pt unbezeled) confirmed. The page words the spacing as "about 12 points ... works well" (a guideline, not a minimum).

| Platform | Default control | Minimum control |
|---|---|---|
| iOS, iPadOS | 44 x 44 pt | 28 x 28 pt |
| macOS | 28 x 28 pt | 20 x 20 pt |
| tvOS | 66 x 66 pt | 56 x 56 pt |
| visionOS | 60 x 60 pt | 28 x 28 pt |
| watchOS | 44 x 44 pt | 28 x 28 pt |

Spacing between targets **[A]**: about 12 pt around bezeled elements; about 24 pt around elements without a bezel.

### 3b. Margins, bars, safe areas **[S]** (not on HIG layout page; sources: Apple Design Resources https://developer.apple.com/design/resources/, UIKit defaults, community specs e.g. https://www.ios-resolution.com / https://useyourloaf.com/blog/iphone-14-screen-sizes/). Verify per device; these are starting points.

Status: every row below is **unverified, needs measurement** (checked: layout.json prints none of them; no Apple page was found that prints them; the URLs above were not re-fetched as evidence). 16/20 pt margins, 44 pt nav bar, 49 pt tab bar, 34 pt home indicator, and the 47/50/59/62 top insets are iOS 13-18 era UIKit knowledge and are not known to hold for iOS 26 floating bars. The device-size tables mentioned in the layout change log (iPhone 17 etc.) are on a separate Apple page not fetched here (open question 15).

| Item | Value (pt) | Note |
|---|---|---|
| Standard content margin, compact width | 16 | UIKit default layoutMargins |
| Content margin, regular width / iPad | 20 | readable content guide also limits width |
| Row padding grouped lists | 16 leading | inset grouped lists inset by margin |
| Navigation bar height | 44 (large title area ~96) | classic; iOS 26 bars float, glass |
| Tab bar height | 49 + home indicator | iOS 26 tab bar floats as a capsule; measure |
| Home indicator bottom inset | 34 | notched iPhones |
| Top safe inset (iPhone) | 47 / 50 / 59 / 62 | by model (notch -> Dynamic Island); do not hard-code |
| Spacing scale | 4, 8, 12, 16, 20, 24 | 4/8-pt base grid in Apple kits; informal |

### 3c. Corner radii **[S]/[D]**
Apple does not print radii. Concentric rule is **[A]**; formula is **[D]**.

| Rule | Formula |
|---|---|
| Concentric inner radius | `inner = outer - inset` (clamp at 0). Where inset is the gap between parent edge and child edge. |
| Capsule | `border-radius: 9999px` / `calc(infinity * 1px)`; iOS 26 buttons/controls/toolbars/tab bars are capsule-like |
| Continuous curve ("squircle") | Apple uses continuous corners (not circular arcs) (**unverified**: no HIG page states this; the HIG only says shapes are concentric and follow hardware curvature). CSS `corner-shape: squircle`: CORRECTED/UPDATED 2026-12-13 per MDN BCD 8.1.13: Chrome/Edge 139, Safari 27.3 (desktop and iOS) which is **beta only as of 2026-12-13** (27.3 beta released 2026-12-07 and its notes say "Added support for the `corner-shape` property", https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes; latest stable Safari is 27.2, so no stable Safari has it), Firefox "preview" only (not shipped); MDN marks it limited availability. Fallback: plain `border-radius`. **verified (https://developer.mozilla.org/en-US/docs/Web/CSS/corner-shape)** for the keywords (round, scoop, bevel, notch, square, squircle), **secondary (BCD)** for the versions. Note `squircle` = `superellipse(2)`, which is not necessarily Apple's curve. |
| Measured radii (cards, sheets, list sections, window) | Not available from Apple. Measure from Design Resources / device screenshots. |

### Web adoption
- Tokens: `--hig-space-1..6`, `--hig-margin` (16, 20 on wide), `--hig-radius-*`, `--hig-hit-min` (44 touch, 28 pointer fine, 20 compact mac).
- Hit target: use `pointer: coarse` / `pointer: fine` and `hover: hover` media features to choose 44 vs 28 pt-equivalents. Use `min-block-size`/`min-inline-size` on interactive hosts, or a pseudo-element to enlarge the hit area without changing visuals. Keep >= 12 px gap.
- px vs pt: CSS px approximates pt at 1x. Keep one unit (px or rem). If rem, tie to Dynamic Type (see section 5).
- Safe areas: `padding-inline: max(var(--hig-margin), env(safe-area-inset-left))`; likewise right, top, bottom. Requires `viewport-fit=cover` on the page meta (page-level). `env()` works inside shadow DOM (**unverified**, not checked). `env(safe-area-inset-*)` support: Chrome 69, Firefox 65, Safari 11 (**verified**, MDN BCD 8.1.13, https://developer.mozilla.org/en-US/docs/Web/CSS/env).
- Support (MDN BCD 8.1.13, 2026-12-13): `@container` Chrome 105, Firefox 110, Safari 16; `:dir()` Chrome 120, Firefox 49, Safari 16.4; `:host-context()` Chrome only (Firefox, Safari: no).
- Logical properties everywhere: `padding-inline`, `margin-block`, `inset-inline-start`, `border-start-start-radius` etc. No `left/right`.
- Size classes: container queries on the component/page container (`@container (inline-size >= 640px)`), not device. Define named breakpoints as tokens/documented constants: compact < regular boundary is not published by Apple (iPhone portrait compact; iPad full width regular). **[D]** ~~Pick values (open question).~~ Answered by G17-1 (horizontal 640px) and G17-2 (vertical 480px), see open question 7.
- Concentric corners: `--hig-radius-outer`, `--hig-inset`, `border-radius: max(0px, calc(var(--hig-radius-outer) - var(--hig-inset)))`. Components set `--hig-inset` for children via custom properties.
- Readable width: cap long text with `max-inline-size: ~65ch`. **[D]**
- Do not use fixed heights on rows; use `min-block-size` so Dynamic Type growth works.

---

## 4. Materials

### Summary
Two families **[A]** (materials page):
1. **Liquid Glass**: functional layer for controls and navigation (toolbars, tab bars, sidebars, sheets, popovers, alerts) floating above content.
2. **Standard materials**: content-layer separation (blur + vibrancy), 4 thicknesses on iOS.

Liquid Glass rules **[A]**:
- Do not use in the content layer. Exception: transient interactive elements (slider/toggle knob becomes glass while pressed).
- Use sparingly in custom controls; limit to the most important functional elements.
- Two variants: **regular** (blurs and adjusts luminosity; default; use for text-heavy or busy backgrounds: alerts, sidebars, popovers) and **clear** (highly translucent; only over visually rich media like photo/video).
- Clear over bright content: add a dark dimming layer, 35% opacity **[A]**. Not needed over dark content or when AVKit controls bring their own.
- Appearance changes with the user's Liquid Glass preference setting (iOS 26 clear/tinted option) and with Reduce Transparency / Increase Contrast.
- Small elements (toolbars, tab bars) adapt light/dark from the content below; symbols are monochrome by default. Large elements (sidebars) look more opaque for legibility.
- Tint: a color applied to glass reads as stained glass; use for a primary action; color goes on the background, not on the label. Avoid tinting many controls.
- Scroll edge effect: blur + fade of content beneath bars.
- Elements morph (button to menu/popover); knobs turn to glass on interaction (motion doc covers detail).
- Prefer system components (they adopt automatically); if custom glass is needed, there are APIs (Glass regular/clear, tint, interactive, containers) in SwiftUI/UIKit. Web has no native equivalent.

Where glass is / is not used **[A]** (adopting-liquid-glass + materials):

| Glass | Not glass (standard material or opaque) |
|---|---|
| tab bar, toolbar, navigation bar, sidebar, sheets and half sheets, popovers, menus, alerts, action sheets, prominent buttons, slider/toggle knobs while active, Control Center, search | app background, list/table content, cards, text content, content-layer fills |

Status: **verified** in materials.json / adopting-liquid-glass.json for tab bars, toolbars, sidebars, sheets, half sheets, popovers, menus, action sheets, alerts, prominent buttons (color.json) and active slider/toggle knobs. **Unverified** for "navigation bar", "search" and iOS "Control Center" (Control Center appears in materials.json only for tvOS). The right column (not glass) is the doc's own inference from "use standard materials in the content layer, such as app backgrounds"; cards and list content are **unverified**.

Standard materials, iOS **[A]**: ultraThin, thin, regular (default), thick. Thicker = more opaque, better contrast for fine text. Thinner = more context shows through. Vibrant label levels: default, secondary, tertiary (avoid quaternary on the thinnest materials) **[A]**; fills: default, secondary, tertiary; one separator level. Choose by semantic meaning, not apparent color.
macOS **[A]** (NSVisualEffectView.Material, names only; **verified** against https://developer.apple.com/tutorials/data/documentation/appkit/nsvisualeffectview/material-swift.enum.json, NOT printed on the materials HIG page. The enum also lists deprecated appearanceBased, light, dark, mediumLight, ultraDark): titlebar, selection, menu, popover, sidebar, headerView, sheet, windowBackground, hudWindow, fullScreenUI, toolTip, contentBackground, underWindowBackground, underPageBackground. Blending modes: behind window, within window.

Status: Liquid Glass rules, regular/clear variants, 35% dim layer, four iOS standard materials (ultra-thin, thin, regular default, thick), vibrancy levels: **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/materials.json)**. HIG says "consider adding a dark dimming layer of 35% opacity" (a suggestion, not a requirement). visionOS/tvOS/watchOS material details are not covered here.

Numeric recipes (no Apple numbers published):

| Item | Starting value | Tag |
|---|---|---|
| Dim layer under clear glass over bright content | rgba(0,0,0,.35) | A |
| ultraThin / thin / regular / thick backdrop | e.g. `blur(~12 / 20 / 30 / 40px) saturate(1.8)` with bg alpha ~.2 / .35 / .5 / .7 | D (to tune against real iOS screenshots). **unverified, needs measurement**: no source for any of these numbers. |
| Regular glass fill, light/dark | white ~.5 alpha / black-ish ~.3 alpha + 1px inner highlight border | D (to tune). **unverified, needs measurement.** |

### Web adoption
- Real Liquid Glass (refraction/lensing) is not possible in plain CSS. Approximation: `backdrop-filter: blur() saturate()`, translucent fill, inner highlight (`box-shadow: inset 0 1px 0 ...`), thin border, optional SVG `feDisplacementMap` filter for lensing (Chromium only for backdrop-filter + SVG filter; Safari/Firefox limited). Decision for owner.
- Tokens: `--hig-material-ultrathin|thin|regular|thick`, `--hig-glass-regular`, `--hig-glass-clear`, `--hig-glass-tint` (color-mix of accent), `--hig-glass-dim: rgb(0 0 0 / .35)`.
- Vibrant text: no `mix-blend-mode` equivalent that matches; use the semantic label colors (secondary/tertiary alpha) on top; test contrast on the worst-case backdrop.
- `@media (prefers-reduced-transparency: reduce)`: replace blur/translucent fills with opaque solid tokens (`--hig-bg-secondary` + separator border). CORRECTED 2026-12-13 (MDN BCD 8.1.13, https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency): Chrome/Edge 118, Firefox 113 only behind the pref `layout.css.prefers-reduced-transparency.enabled`, Safari not supported (the earlier text "Safari partial" was wrong); MDN status: experimental, limited availability. Also provide an attribute/token hook `--hig-transparency: 0|1` for apps to force it. **[D]**
- `@media (prefers-contrast: more)`: raise fill opacity, add a visible border, use increased-contrast colors.
- Feature detect: `@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))`; fallback is an opaque tint. `backdrop-filter` support (MDN BCD 8.1.13, verified): Chrome 76, Firefox 103, Safari 18 unprefixed (`-webkit-` since Safari 9). The claim "SVG filter in backdrop-filter is Chromium only" is **unverified**.
- Performance: `backdrop-filter` is expensive; limit layers and size; no nested backdrop-filter; avoid animating blur radius.
- Shadow DOM: backdrop-filter works but an ancestor's `filter`, `opacity < 1`, `mask`, or `will-change` can make the backdrop root isolate; document the rule that glass must sit directly over the content it blurs.
- Structure rule to encode in the library: glass only in control/navigation components; content components (list, card, text) use standard materials or solid fills.

---

## 5. Accessibility (foundations-relevant parts)

### Summary **[A]** (accessibility page unless noted)
- Support text enlargement of at least 200% (140% on watchOS); Dynamic Type is the mechanism.
- Contrast (WCAG AA as used by Apple): text up to 17 pt needs 4.5:1; 18 pt and above or bold needs 3:1. Provide a higher-contrast scheme under Increase Contrast if defaults fall short. Check both appearances. Dark mode page recommends 7:1 for small custom text.
- Prefer system colors (they have accessible variants).
- Do not use color alone. Add shapes, icons, text.
- Reduce Motion: reduce auto/repeating animation, zoom, scale, peripheral motion. Tighten springs (less bounce), track gestures directly, avoid z-depth animation, replace x/y/z transitions with fades, avoid animating into/out of blur. (Motion doc covers more.)
- Reduce Transparency and Increase Contrast modify Liquid Glass; custom elements must be tested with each, alone and together **[A]** (adopting-liquid-glass).
- Control sizes and spacing: see 3a.
- Provide alternatives to gestures; keep keyboard-only operation (Full Keyboard Access); avoid auto-dismiss timers; provide labels for VoiceOver and Voice Control; offer captions for media.
- Default/min type sizes **[A]**: iOS/iPadOS 17/11 pt, macOS 13/10, tvOS 29/23, visionOS 17/12, watchOS 16/12.
- Status: **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json)**: 200% / 140% text enlargement, type-size table (all 10 values), contrast table, Reduce Motion list, no timers, keyboard-only, gesture alternatives. Detail corrections: the HIG contrast table reads "up to 17 pts: all weights 4.5:1; 18 pts: all weights 3:1; all sizes bold: 3:1" (so "18 pt and above" is an extension of the table, which lists exactly 18), and the HIG also names APCA as an alternative standard to WCAG. The sentence "WCAG AA as used by Apple" is the HIG wording ("values from WCAG Level AA").

| Setting | Apple behavior | Web signal |
|---|---|---|
| Dark Mode | dark palette | `prefers-color-scheme: dark` |
| Increase Contrast | stronger colors, borders | `prefers-contrast: more` (also `less`, `custom`) |
| Reduce Motion | fewer/gentler animations | `prefers-reduced-motion: reduce` |
| Reduce Transparency | opaque materials | `prefers-reduced-transparency: reduce` (Chrome/Edge 118; Firefox 113 behind a pref; Safari none, per MDN BCD 8.1.13) |
| Dynamic Type | scaled text | rem-based sizing + browser font-size; no direct media query |
| Bold Text | heavier weights | none (no standard signal) |
| Differentiate Without Color | shapes in addition to color | none (use always-on shape cues) |
| Liquid Glass look (clear/tinted pref.) | user preference | none (offer a CSS hook) |
| Forced colors | n/a on Apple | `forced-colors: active` |

### Web adoption
- Dynamic Type: all sizes in `rem` (and `em` for component-internal), never px for text; page root respects the browser font setting. Layout min sizes as `min-block-size` in rem so rows grow. Test at 200%.
- Reflow: wrapping with `flex-wrap`, container queries so toolbars stack at large text sizes.
- `prefers-reduced-motion`: Chrome 74, Edge 79, Firefox 63, Safari 10.1 (**verified**, MDN BCD 8.1.13, https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion). `forced-colors`: Chrome 89, Firefox 89, Safari 16. `prefers-contrast` has `more`/`less`/`custom`: only the support versions were checked, not that each keyword is implemented in each browser.
- Reduce Motion: wrap all transitions in `@media (prefers-reduced-motion: no-preference)` (opt-in pattern), and swap transforms for opacity fades under `reduce`. Use JS `matchMedia` for Web Animations.
- Reduce Transparency / Increase Contrast: see Materials and Color. Ship a Playwright matrix that emulates these (`page.emulateMedia({ reducedMotion, forcedColors, colorScheme, contrast })`). `reducedTransparency` emulation may not exist in all engines; check.
- ARIA, focus rings, roles: other doc/per-component; foundation rule: visible focus ring token `--hig-focus-ring` (macOS keyboardFocusIndicatorColor analog; blue accent 2-3 px outline, offset). **[D]**
- Contrast CI check: compute WCAG ratios for all token pairs in all 4 variants; fail under 4.5:1 for body text (3:1 for large/bold).
- Targets: >= 44 px coarse pointer by default. Provide a compact (mac-like) density attribute for fine pointer.

---

## 6. Right to left

### Summary **[A]** (right-to-left page)
- System components mirror automatically; custom layout must follow.
- Text alignment follows interface direction; but align a paragraph (3+ lines) by its own language, and keep alignment consistent in a list.
- Digit order inside a number never reverses (541, phone, card numbers). Numerals showing progress/counting order do reverse; glyphs never mirror.
- Flip: progress/slider direction, back/next/previous controls, icons showing reading direction or forward/backward motion, text-like icons (left-aligned bars). Do not flip: logos, universal marks (checkmark), photos/illustrations, icons of real objects (clock), controls meaning a real direction ("right").
- Reverse order of meaningful image sequences (chronological etc.).
- Arabic/Hebrew may need slightly larger size next to uppercase Latin (HIG: "increase the RTL font size by about 2 points").
- Status: **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/right-to-left.json)**. Note the page says Hebrew uses Western Arabic numerals, and Arabic may use Western or Eastern Arabic depending on region. The doc's "numerals showing progress/counting order do reverse" is verified.
- Numeral systems differ by locale (Western vs Eastern Arabic).

### Web adoption
- `dir` inherits from the document; components must not set `dir`. Use `:host(:dir(rtl))` (Baseline 2023; verify) or `[dir=rtl]` fallback with `:host-context()` (Chromium only; avoid).
- Logical CSS only (see Layout). Flex/grid follow `dir` automatically.
- Icons: a `mirror-in-rtl` convention per icon (`:host(:dir(rtl)) .icon[data-mirror] { transform: scaleX(-1); }`), default off. Sliders/progress use `inline-start` fill.
- Numbers: `Intl.NumberFormat(locale)`; `unicode-bidi: isolate` for embedded LTR; `<bdi>` for user content; `text-align: start`, `text-align: match-parent` where needed. Paragraph alignment by content: `dir="auto"` on user-generated text.
- Keyboard: ArrowLeft/Right semantics flip in RTL for horizontal widgets (tabs, sliders, segmented controls). Must be tested.
- Test: Storybook/Playwright story with `dir=rtl` for every component.

---

## 7. Branding

### Summary **[A]** (branding page)
- Brand through voice/tone, accent color used judiciously (primary actions, status, selected tab), content-layer color beneath glass controls, optionally custom font for headlines only (keep legible, Dynamic Type, Bold Text).
- Use familiar components; customize only while preserving size, placement, behavior.
- Branding defers to content; avoid logo repetition; launch screen not a branding opportunity.
- Colorful backgrounds: prefer monochrome toolbars/tab bars. Monochrome content: brand accent works well.
- Do not use Apple trademarks in the app name or images.
- Status: **verified (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/branding.json)**. The "content-layer color beneath glass controls" bullet is a paraphrase of the accent-color paragraph and should be read with the color page; "prefer monochrome toolbars/tab bars over colorful backgrounds" is on the color page (Liquid Glass color), not on branding.

### Web adoption
- Single theming surface: `--hig-accent`, optional `--hig-accent-contrast` (text on accent), optional `--hig-font-display`. Everything else is not themable by default.
- Library docs: ship a "do not brand controls" note. Provide accent only; no per-component brand overrides in v1. (Open question.)
- Trademark: do not name the library or components with Apple marks (e.g. avoid "iOS", "Apple", "Liquid Glass" in package names; descriptive use in docs is for legal review). Do not ship SF Pro, SF Symbols (license restricted to Apple platforms design/dev use). **[D]** (needs legal check)

---

## Open questions (owner decides)

1. **Color values source**: use iOS 26 accent table (1a) exactly, or the older iOS 13-18 set? Also: do we measure iOS 26 label/fill/background values ourselves (Apple does not print them), or ship the iOS 13 era ones?
2. **Platform scope**: mimic iOS/iPadOS only, macOS only, or both with a density switch (44 vs 28 pt targets, spacing)? Same for the macOS semantic colors (selection, unemphasized, window background).
3. **Theme override**: allow an explicit light/dark override (attribute) beyond OS preference, given HIG says avoid app-level appearance settings? (Needed at least for docs/demo.)
4. **Liquid Glass fidelity**: plain CSS approximation only, or add SVG displacement/lensing for Chromium? What do we do in Safari/Firefox? Is `backdrop-filter` mandatory or optional with an opaque fallback?
5. **Reduce Transparency**: rely on `prefers-reduced-transparency` (limited support) plus a manual token, or also infer from `prefers-contrast`?
6. **Corner radii**: measure iOS 26 radii from Apple Design Resources / devices, or choose our own scale? Use `corner-shape: squircle` progressively?
7. **Size classes**: pick the CSS breakpoints (container query widths) that stand in for compact/regular. **Answered (G17-1, G17-2, 2026-12-14):** horizontal compact below 640px, regular at 640px and wider; vertical compact below 480px, regular at 480px and higher (docs/decisions.md).
8. **Units**: px or rem as base unit for spacing and radii (rem scales with Dynamic Type; px matches pt 1:1).
9. **P3 colors**: derive and ship P3 variants, or sRGB only?
10. **Increased-contrast values** for semantic colors (labels, fills, backgrounds): not printed; measure or define our own?
11. **Branding surface**: accent only, or also font and shape tokens? Accent contrast helper included?
12. **Forced colors / non-Apple a11y**: include forced-colors support (beyond HIG) in v1?
13. **Legal**: naming and fonts (SF Pro not redistributable on the web; fallback stack `system-ui, -apple-system`). Confirm approach.
14. **Target OS version** (new, 2026-12-13): the Apple Design Resources page now lists UI kits for iOS 27 / iPadOS 27 / macOS 27 only (watchOS 26, visionOS 26 remain). Is the target iOS 26 / macOS 26 (as the project brief says) or the current 27? The HIG color table printed June 2025 for iOS 26 may or may not be what iOS 27 uses; the HIG color page's last change-log entry is Dec 16, 2025.
15. **Layout specifications page** (new): the layout change log mentions per-device specification tables (iPhone 17 family etc.) that are not in layout.json. Locate and read that page for real screen sizes and safe-area insets, instead of the unverified table 3b.
16. **SwiftUI vs UIKit grays** (new): the HIG says SwiftUI `Color.gray` is the equivalent of UIKit `systemGray`, but its Feb 2024 change log says the two were distinguished. Which gray values does a web mimic use?
17. **Apple design kit as the value source** (new): to settle 1c-1e, 3b, 3c and the materials recipes, someone with Figma/Sketch can inspect the iOS 27 (or any available 26) kit or measure a device. Is that wanted, and who does it?
18. **Browser baseline** (new): `corner-shape` is Chrome/Edge 139 and Safari 27.3 only, `prefers-reduced-transparency` has no Safari support, `light-dark()` with images needs Chrome 150 / Firefox 150 / Safari 27. Which minimum browser versions does the library commit to?

---

## Verification log (2026-12-13)

Method: HIG JSON re-fetched with curl into the session scratchpad and searched with jq. Web support from @mdn/browser-compat-data 8.1.13 (published 2026-12-10, https://unpkg.com/@mdn/browser-compat-data/data.json), the data behind MDN. caniuse was not queried (BCD only), so every "secondary (BCD)" version number should get a second look before shipping.

| # | Checked | Result | Source |
|---|---|---|---|
| 1 | 12 system accent colors x 4 variants (48 values), section 1a | confirmed, 0 differences | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/color.json |
| 2 | 6 system grays x 4 variants (24 values), section 1b | confirmed, 0 differences | same |
| 3 | "visionOS uses the dark default values" | confirmed | same |
| 4 | macOS / tvOS / watchOS RGB for system colors | could not verify: HIG prints one unified set, no per-platform values | same |
| 5 | macOS dynamic color names (1f) | confirmed (all names in AppKit table) | same |
| 6 | "Do not hard-code system color values" | confirmed | same |
| 7 | Old iOS 13-18 blue 0,122,255 / 10,132,255 | could not verify (not on HIG page; 0,122,255 only as light `link` in a dump) | https://noahgilmore.com/blog/dark-mode-uicolor-compatibility/ |
| 8 | label, secondary/tertiary/quaternary label, placeholder, separators, link (1c) | confirmed against the secondary dump; not iOS 26-specific; link for iOS 26 could not verify | https://noahgilmore.com/blog/dark-mode-uicolor-compatibility/ , https://gist.github.com/CreatureSurvive/1788cd3d2587886ff70344e716c5af53 , https://swiftuicolors.com/ios-colors |
| 9 | Fills (1d) | confirmed against Noah Gilmore (light also swiftuicolors); no independent dark source | same |
| 10 | Background tiers, light and dark base (1e) | confirmed against 2 to 3 dumps | same |
| 11 | Dark elevated background values (1e) | could not verify; the earlier source note was corrected (Design Resources and Noah Gilmore do not print them); only systemGroupedBackground 1C1C1E elevated hinted | https://github.com/margelo/nitro-ui/issues/895 |
| 12 | UIKit docs JSON for numeric color values | none printed | https://developer.apple.com/tutorials/data/documentation/uikit/uicolor/label.json |
| 13 | Apple UI kit for iOS 26 | not available: current kits are iOS 27 / macOS 27; values not inspected (needs Figma/Sketch) | https://developer.apple.com/design/resources/ |
| 14 | Dark mode facts: 4.5:1, 7:1, base/elevated, platforms, no app setting | confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/dark-mode.json |
| 15 | Hit targets, 5 platforms (10 values) and 12 / 24 pt spacing | confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json |
| 16 | Default/min type sizes (10 values) | confirmed | same |
| 17 | Contrast table 4.5:1 / 3:1; 200% / 140% text | confirmed; corrected wording: table lists "18 pts" exactly and names APCA | same |
| 18 | tvOS 60/80 pt safe area, grid widths 160-860, 40 / 100 pt spacing; visionOS 60 pt, 3 glyph / 2 text buttons | confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/layout.json |
| 19 | Concentric rule, rounder controls, larger sheet radius, larger row height and section radius | confirmed, but source is adopting-liquid-glass, not the layout page; no radii printed | https://developer.apple.com/tutorials/data/documentation/technologyoverviews/adopting-liquid-glass.json |
| 20 | iOS margins 16/20, bar heights 44/49, home indicator 34, top insets, spacing scale (3b) | could not verify: not on the layout page; needs measurement | layout.json |
| 21 | Corner radii (cards, sheets, windows) (3c) | could not verify: Apple prints none | adopting-liquid-glass.json |
| 22 | Liquid Glass rules, regular/clear, 35% dim, 4 standard iOS materials | confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/materials.json |
| 23 | macOS NSVisualEffectView material names | confirmed (AppKit JSON; not on the HIG page) | https://developer.apple.com/tutorials/data/documentation/appkit/nsvisualeffectview/material-swift.enum.json |
| 24 | Glass / not-glass table: navigation bar, search, iOS Control Center | could not verify (Control Center only for tvOS in HIG) | materials.json |
| 25 | Blur / alpha / glass fill recipes | could not verify: derived by us, needs measurement | n/a |
| 26 | RTL guidance (flip / don't flip, digits, 2 pt font bump) | confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/right-to-left.json |
| 27 | Branding guidance, trademark note | confirmed | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/branding.json |
| 28 | `light-dark()` Chrome 123 / Firefox 120 / Safari 17.5 | confirmed | https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark |
| 29 | `light-dark()` colors only, not images | corrected from "colors only" to: images supported Chrome 150, Firefox 150, Safari 27 (BCD) | same |
| 30 | `color-scheme`, `prefers-contrast`, `prefers-reduced-motion`, `color-gamut`, `forced-colors`, `env(safe-area-inset-*)`, `color-mix()`, `@container`, `:dir()` | confirmed with version numbers (see sections above) | https://developer.mozilla.org/en-US/docs/Web/CSS and BCD 8.1.13 |
| 31 | `prefers-reduced-transparency`: "Chromium behind flag, Safari partial" | corrected from that to: Chrome/Edge 118 (no flag in BCD), Firefox 113 behind pref, Safari none | https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency |
| 32 | `corner-shape: squircle` "Chromium 139+, not Safari/Firefox" | corrected from "not Safari" to: Safari 27.3 per BCD; Firefox preview only. Cross-check 2026-12-13: Safari 27.3 is beta (2026-12-07), stable is 27.2, so Safari has no stable support yet (https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes) | https://developer.mozilla.org/en-US/docs/Web/CSS/corner-shape |
| 33 | `accent-color` | Safari 26.2 added (was not stated) | BCD 8.1.13 |
| 34 | `:host-context()` Chromium only | confirmed | BCD 8.1.13 |
| 35 | `env()` works inside shadow DOM; SVG filter in backdrop-filter Chromium only; Playwright `contrast` / `reducedTransparency` emulation; `corner-shape: squircle` equals Apple's curve | could not verify | n/a |
| 36a (added) | Minimum touch target vs the Buttons page (cross-check 2026-12-13) | confirmed, no conflict: Accessibility page table says iOS/iPadOS default 44x44 pt, minimum 28x28 pt; the Buttons page says "a button needs a hit region of at least 44x44 pt" as a general rule. 44 = default, 28 = floor | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json , .../buttons.json |
| 36b (added) | Nav bar 44 / tab bar 49 vs third-party values (cross-check 2026-12-13) | still unverified for Apple; not a contradiction: classic UIKit (44/49) vs Ionic pre-26 (toolbar 44, tab bar 50, verified in source) vs Framework7 iOS 26 styles (navbar 76, toolbar 64, verified in source). Apple HIG JSON (tab-bars, toolbars, layout) prints none of 44/49/50/62/83 | https://github.com/ionic-team/ionic-framework/blob/main/core/src/components/toolbar/toolbar.ios.vars.scss , https://github.com/framework7io/framework7/blob/master/src/core/components/navbar/navbar-vars.less |
| 36 | Swatch PNG pixel values vs alt text | could not verify (images not reachable); alt text is the only printed source | color.json |
