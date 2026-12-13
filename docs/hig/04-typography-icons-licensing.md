# 04 - Typography, icons (incl. animated) and licensing

Research only. Not legal advice; I am not a lawyer. Licence readings below are factual quotes plus plain reading. Have counsel confirm before shipping.

Status tags (every claim carries one): **verified (URL)** = checked today against the named primary source; **secondary (URL)** = third party or derived from a primary source by inference; **unverified** = no source reached, do not rely on it. Researched 2026-12-13; independently fact-checked 2026-12-13 (see "Verification log" at the end). Where the tag is on a table heading it covers every row unless a row says otherwise.

HIG JSON used (verified, fetched 2026-12-13): `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json` and `.../sf-symbols.json`.

---

## 1. Typography

### 1.1 Families

Status: verified (https://developer.apple.com/fonts/ and https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json). Human-readable HIG page: https://developer.apple.com/design/human-interface-guidelines/typography

| Family | Role | Notes |
|---|---|---|
| SF Pro | System font on iOS, iPadOS, macOS, tvOS, visionOS (verified, typography.json "Platform considerations": "SF Pro is the system font in" each of those; fonts page: "the system font for Apple platforms") | "nine weights, variable optical sizes ..., four widths, and includes a rounded variant"; "over 150 languages across Latin, Greek, and Cyrillic scripts" (verified, fonts page) |
| SF Compact (+Rounded) | watchOS system font | "optimized for small sizes and narrow columns"; "includes a rounded variant" (verified, fonts page). Not relevant to a macOS/iOS look |
| SF Mono | Code | "six weights", Latin/Greek/Cyrillic (verified, fonts page) |
| New York (NY) | Serif companion | "six weights", Latin/Greek/Cyrillic, "variable optical sizes" (verified, fonts page). HIG: on macOS available only to Mac Catalyst apps (verified, typography.json) |
| SF Arabic / Armenian / Georgian / Hebrew | Script extensions | "nine weights, a rounded variant, and variable optical sizes" (verified, fonts page) |

- System fonts ship as variable fonts with **dynamic optical sizes**: Text and Display designs merge into one continuous design; the system interpolates per point size. Verified (typography.json: "On all platforms, the system fonts support dynamic optical sizes").
- HIG says use system APIs and **"don't embed system fonts in your app or game"**. Verified (typography.json, "Using system fonts").
- In a running app the system adjusts **tracking at every point size** automatically ("In a running app, the system font dynamically adjusts tracking at every point size"). Mock-ups need manual tracking (table 1.5). Verified (typography.json).
- Avoid Ultralight/Thin/Light weights; prefer Regular, Medium, Semibold, Bold. Verified (typography.json, "Ensuring legibility").

### 1.2 Default and minimum sizes

Status: verified, all 10 values match typography.json, "Ensuring legibility" table (https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json).

| Platform | Default | Minimum |
|---|---|---|
| iOS / iPadOS | 17 pt | 11 pt |
| macOS | 13 pt | 10 pt |
| visionOS | 17 pt | 12 pt |
| tvOS | 29 pt | 23 pt |
| watchOS | 16 pt | 12 pt |

### 1.3 Text styles

Status: verified. All 11 iOS rows (weight, size, leading, emphasised weight) and all 11 macOS rows match typography.json, "Specifications" (iOS: tab "Large (default)"; macOS: "macOS built-in text styles"). https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json

Pt on a web page: treat 1 pt = 1 CSS px (secondary: common web convention, Apple does not define it for CSS). Weight shown is the default weight; "Emph." is the emphasised weight. HIG: emphasised weights "can be medium, semibold, bold, or heavy" (verified).

**iOS / iPadOS, Large (default) Dynamic Type size**

| Style | Weight | Size | Leading | Emph. |
|---|---|---|---|---|
| Large Title | Regular | 34 | 41 | Bold |
| Title 1 | Regular | 28 | 34 | Bold |
| Title 2 | Regular | 22 | 28 | Bold |
| Title 3 | Regular | 20 | 25 | Semibold |
| Headline | Semibold | 17 | 22 | Semibold |
| Body | Regular | 17 | 22 | Semibold |
| Callout | Regular | 16 | 21 | Semibold |
| Subhead | Regular | 15 | 20 | Semibold |
| Footnote | Regular | 13 | 18 | Semibold |
| Caption 1 | Regular | 12 | 16 | Semibold |
| Caption 2 | Regular | 11 | 13 | Semibold |

**macOS built-in text styles** (no Dynamic Type on macOS: verified, typography.json "macOS doesn't support Dynamic Type")

| Style | Weight | Size | Leading | Emph. |
|---|---|---|---|---|
| Large Title | Regular | 26 | 32 | Bold |
| Title 1 | Regular | 22 | 26 | Bold |
| Title 2 | Regular | 17 | 22 | Bold |
| Title 3 | Regular | 15 | 20 | Semibold |
| Headline | Bold | 13 | 16 | Heavy |
| Body | Regular | 13 | 16 | Semibold |
| Callout | Regular | 12 | 15 | Semibold |
| Subheadline | Regular | 11 | 14 | Semibold |
| Footnote | Regular | 10 | 13 | Semibold |
| Caption 1 | Regular | 10 | 13 | Medium |
| Caption 2 | Medium | 10 | 13 | Semibold |

macOS also has "dynamic system font variants" for controls, menus, menu bar, tool tips, palettes, titles, messages, labels, plus user document and user fixed-pitch fonts, and "Bold system font" / "System font". Verified (typography.json, macOS "Dynamic font variant" table; the API column is empty in the JSON).

### 1.4 Dynamic Type sizes (iOS/iPadOS)

Status: verified. Body, Large Title, Footnote and Caption 2 (size/leading) for all 12 settings match the 12 per-setting tables in typography.json (xSmall ... xxxLarge, AX1 ... AX5). The ratio line below was recomputed (body size / 17) and is correct to 2 decimals. https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json

Body / Large Title (size/leading) per user setting. Other styles scale along the same table in the HIG.

| Setting | Body | Large Title | Footnote | Caption 2 |
|---|---|---|---|---|
| xSmall | 14/19 | 31/38 | 12/16 | 11/13 |
| Small | 15/20 | 32/39 | 12/16 | 11/13 |
| Medium | 16/21 | 33/40 | 12/16 | 11/13 |
| **Large (default)** | **17/22** | **34/41** | 13/18 | 11/13 |
| xLarge | 19/24 | 36/43 | 15/20 | 13/18 |
| xxLarge | 21/26 | 38/46 | 17/22 | 15/20 |
| xxxLarge | 23/29 | 40/48 | 19/24 | 17/22 |
| AX1 | 28/34 | 44/52 | 23/29 | 20/25 |
| AX2 | 33/40 | 48/57 | 27/33 | 24/30 |
| AX3 | 40/48 | 52/61 | 33/40 | 29/35 |
| AX4 | 47/56 | 56/66 | 38/46 | 34/41 |
| AX5 | 53/62 | 60/70 | 44/52 | 40/48 |

Ratio body(size)/17: xSmall 0.82, Small 0.88, Medium 0.94, Large 1, xLarge 1.12, xxLarge 1.24, xxxLarge 1.35, AX1 1.65, AX2 1.94, AX3 2.35, AX4 2.76, AX5 3.12. Note: styles do not scale linearly (Large Title grows less than Body); a single multiplier is an approximation. watchOS, tvOS and visionOS have their own tables (not needed here).

### 1.5 Tracking (letter-spacing)

Status: verified. Every selected row below (all 14 rows x 3 families) matches typography.json, "Tracking values". Headings mapped from the JSON headings (not just order): "iOS, iPadOS, visionOS tracking values" has tabs SF Pro, SF Pro Rounded, New York. https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json

The HIG unit note is verbatim: "Not all apps express tracking values as 1/1000 em. Point size based on image resolution of 144 ppi for @2x and 216 ppi for @3x designs ..." (verified). To get CSS: `letter-spacing: <value/1000>em` (derived arithmetic, secondary). Selected rows (full 6-96 pt tables in the HIG; SF Pro and Rounded have 65 rows 6-96, New York has 58 rows 6-260):

| pt | SF Pro (iOS/iPadOS/visionOS table; macOS 1/1000 column identical) | SF Pro Rounded | New York | em (SF Pro) |
|---|---|---|---|---|
| 10 | +12 | +58 | +16 | +0.012 |
| 11 | +6 | +52 | +11 | +0.006 |
| 12 | 0 | +46 | +6 | 0 |
| 13 | -6 | +40 | +4 | -0.006 |
| 15 | -16 | +30 | 0 | -0.016 |
| 17 | -26 | +22 | -4 | -0.026 |
| 20 | -23 | +18 | -10 | -0.023 |
| 22 | -12 | +16 | -10 | -0.012 |
| 24 | +3 | +15 | -11 | +0.003 |
| 28 | +14 | +13 | -12 | +0.014 |
| 34 | +12 | +12 | -14 | +0.012 |
| 48 | +8 | +8 | -14 | +0.008 |
| 60 | +4 | +4 | -15 (corrected: New York has no 60 pt row; neighbours 58 and 62 pt are both -15, so -15 is an interpolation, not a HIG value) | +0.004 |
| 80 | 0 | 0 | -16 | 0 |

Corrections from the fact-check:
- The original "80+" row said SF Pro/Rounded 0 and New York -16. SF Pro and Rounded are 0 for 80-96 pt (verified, last HIG row 96). New York stays -16 up to 160 pt, then -17 at 180-200 pt and -18 at 220-260 pt (verified), so "-16 at 80+" is wrong beyond 160 pt.
- The macOS tracking table has the same 1/1000 em values as the iOS SF Pro table at all 65 sizes (verified), but its "Tracking (points)" column differs at two rows: 52 pt (iOS +0.33, macOS +0.31) and 53 pt (iOS +0.31, macOS +0.33). Likely a transposition in Apple's data; unverified which is right. Using 1/1000 em avoids the issue.
- The iOS SF Pro table is also not identical to the tvOS table (verified, differs). visionOS shares the iOS table per the HIG heading.
- SF Compact has its own curve (watchOS only; verified, separate "SF Compact" table under "watchOS tracking values").

Observations (secondary: derived from the verified table; checked against the numbers: minimum is -26 at 17 pt, +3 at 24 pt, +14 at 28-30 pt, 0 from 80 pt):
- Curve is **U-shaped**: positive at small sizes (looser), most negative around 17-20 pt, back to positive around 24-34 pt, trending to 0 at 80+. A single `letter-spacing` per text style is therefore needed; there is no one global value.
- Per-style em values for a token set can be derived from the style size row above.

### 1.6 Web adoption

**Engine support** (verified today against MDN browser-compat-data 8.1.13, published 2026-12-10, https://unpkg.com/@mdn/browser-compat-data/data.json, `css.properties.font-family.*` and `css.properties.font-optical-sizing`; keyword definitions: MDN https://developer.mozilla.org/en-US/docs/Web/CSS/font-family and CSS Fonts 4 Working Draft of 3 December 2026, https://www.w3.org/TR/css-fonts-4/#generic-font-families):

| Keyword | Chrome / Edge | Firefox | Safari / iOS Safari | Status |
|---|---|---|---|---|
| `system-ui` | 56 / 79 | 92 (as `-apple-system` alias from 43, macOS only) | 11 (alias from 9) | verified (BCD). caniuse-db 1.0.30001833 `font-family-system-ui` also shows full support in current versions (secondary) |
| `ui-sans-serif`, `ui-serif`, `ui-monospace`, `ui-rounded` | not supported (all Chromium incl. Android Chrome and WebView) | not supported | 13.1 / iOS 13.4 | verified (BCD). Spec text: "ui-rounded is not expected to map to any font on platforms without an appropriate system font" (same sentence for the other three) |
| `font-optical-sizing` | 79 / 17 | 62 | 13.1 / 13.4 | verified (BCD). Initial value `auto` verified (MDN https://developer.mozilla.org/en-US/docs/Web/CSS/font-optical-sizing) |

Correction: the original table said `-apple-system` is a "WebKit-only alias". BCD records Firefox 43+ also supports `-apple-system` as an alias of `system-ui` on macOS only (verified). Chromium: the Chromium source lists `BlinkMacSystemFont` (its own macOS alias, https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/platform/fonts/font_family_names.json5) and I found no `-apple-system` handling in the Blink font files I searched, so whether Chromium honours `-apple-system` is unverified. The WebKit post https://webkit.org/blog/3709/using-the-system-font-in-web-content/ (2015-07-27, Myles Maxfield) verifies only that `-apple-system` selects San Francisco on iOS 9 / OS X 10.11 and that unsupporting platforms fall back to the next family.

**What each keyword resolves to**

| Keyword | Apple WebKit (Safari, WKWebView) | Windows | Linux | Android | Status |
|---|---|---|---|---|---|
| `system-ui` | SF Pro (secondary: web.dev says "On macOS, the system-ui font is San Francisco", https://web.dev/blog/more-variable-font-options-in-chromium-83) | Chromium returns the OS menu font (verified in source: `FontCache::SystemFontFamily()` returns `MenuFontFamily()`, https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/platform/fonts/win/font_cache_skia_win.cc). Exact family unverified (expected Segoe UI). Corrected: Microsoft says that in HTML "you will need to specify the Segoe UI Variable font in CSS" (https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography), so `system-ui` should not be assumed to give Segoe UI Variable on Windows 11 | Chromium: family is set by the platform layer at startup (verified in source, `font_cache_linux.cc`: `SetSystemFontFamily`); which setting feeds it is unverified. The original "fontconfig default (Cantarell, Ubuntu, Noto Sans, DejaVu)" is unverified | Chromium: Skia default font manager family, "sans-serif" if it exists, otherwise the first entry in fonts.xml (verified in source comment, `font_cache_android.cc`). "Roboto" is unverified (typical, not guaranteed; OEM fonts differ) | see per-cell |
| `-apple-system` | SF Pro (verified for iOS 9 / OS X 10.11 by the WebKit post) | ignored by engines that do not know it (BCD), see correction above | same | same | see above |
| `ui-sans-serif` | maps to the UI sans (secondary: spec text, "the sans-serif variant of the system's user interface") | not honoured by Chromium/Firefox, falls to the next family | same | same | verified (BCD) |
| `ui-rounded` | SF Pro Rounded is the expected mapping (secondary: spec says "rounded variant of the system's user interface"; the SF Pro Rounded name itself is unverified) | not supported | same | same | verified (BCD) |
| `ui-monospace` | SF Mono expected (secondary; unverified which font) | not supported | not supported | not supported | verified (BCD) |
| `ui-serif` | New York expected (secondary; unverified which font) | not supported | not supported | not supported | verified (BCD) |

Not checked: Firefox and WebKitGTK behaviour of `system-ui` on Windows/Linux, and whether `ui-*` work inside WKWebView (BCD only lists Safari). Both unverified.

Practical reading:
- `system-ui` is honoured by all current engines (verified, BCD). On macOS it resolves to SF even in Chromium (Electron): secondary (web.dev article above). Automatic optical sizing by the OS in Chromium: unverified (the article only shows the `opsz` axis is exposed on macOS Catalina).
- The `ui-*` keywords other than `system-ui` are Safari/WebKit-only (verified, BCD). Tauri on macOS uses WKWebView, on Linux WebKitGTK (`webkit2gtk`), on Windows WebView2 (Chromium), on Android the system WebView (Chromium) (verified, https://v2.tauri.app/reference/webview-versions/). Electron is Chromium-based (secondary, not rechecked). Do not rely on `ui-*` outside Safari/WKWebView; whether WebKitGTK supports them is unverified.
- Always give a real fallback after each keyword (the spec says the `ui-*` keywords may map to nothing, verified).

Suggested token stacks (illustrative; keyword behaviour above is verified, but the quoted family names `"Segoe UI Variable Text"`, `"SF Pro Rounded"`, `"SF Mono"`, `"New York"`, `"Cascadia Mono"` as installed-font names are unverified, and per the corrected table `-apple-system` is not known to be honoured by Chromium):

```css
--hig-font-sans:    system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
--hig-font-rounded: ui-rounded, "SF Pro Rounded", system-ui, sans-serif;
--hig-font-mono:    ui-monospace, "SF Mono", Menlo, Consolas, "Cascadia Mono", monospace;
--hig-font-serif:   ui-serif, "New York", Georgia, serif;
```

**font-optical-sizing**: initial value `auto` (verified, MDN: "The browser will modify the shape of glyphs for optimal viewing"). Mapping font-size to the `opsz` axis: secondary (standard behaviour, not re-quoted from the spec today; the spec section was beyond the fetch window). Apple system fonts via `system-ui` handle it natively: secondary for WebKit, unverified for Chromium. A bundled variable font with an `opsz` axis (Inter 4: verified, the `@fontsource-variable/inter` package ships an `opsz` file, see 2.2) also benefits. Do not set `font-variation-settings: "opsz"` by hand unless needed (author advice, not a fact).

**Rem-based Dynamic Type equivalent**
- (Section status: author design guidance plus arithmetic. Arithmetic rechecked today: 17/16 = 1.0625, 13/16 = 0.8125, 22/17 = 1.294, 16/13 = 1.231, all correct. Browser default 16 px: secondary, common knowledge, not re-sourced.)
- Define type tokens in `rem` (1 rem = browser default 16 px; user can scale in browser/OS settings; that is the web's Dynamic Type). Convert pt→rem as `size/16`: Body 17 → 1.0625rem, Footnote 13 → 0.8125rem, macOS body 13 → 0.8125rem.
- A web page has no OS-level Dynamic Type signal. Browsers expose only default font size (rem/em scale) and page zoom; Safari and WebKit have a `-apple-system-body` shorthand that follows Dynamic Type (verified that the 12 `-apple-system-*` text-style values exist: https://webkit.org/blog/3709/using-the-system-font-in-web-content/; "on iOS only" is unverified, the post does not say so). Option: expose a `--hig-text-scale` custom property (default 1) that scales all text-size tokens, so apps can map their own Settings slider onto it.
- Leading as unitless `line-height` ratios (Body iOS 22/17 = 1.294, macOS 16/13 = 1.231) or as rem.
- Style per platform (iOS vs macOS type sizes) must be picked by the component theme, not by media query (a desktop Electron app may want macOS metrics, an iPad web app iOS metrics). This is about the platform skin (which metric set). Touch-vs-pointer density and hit-target size are a separate axis that docs 01 s3 and 05 s0 drive with `pointer`/`hover` media features (supported since Chrome 41, Firefox 64, Safari 9, MDN BCD 8.1.13). The two are compatible; whether one token set or an explicit `platform` attribute selects the skin is open question Q1 in the README. See Open questions.

---

## 2. Font licensing

### 2.1 What the SF font licence says

**Where the text comes from (three copies checked, all primary):**

| Copy | Source | Version | Status |
|---|---|---|---|
| Web page | https://developer.apple.com/fonts/ , embedded in the page HTML under the footer link "Agreements and Guidelines": "LICENSE AGREEMENT FOR THE APPLE SAN FRANCISCO FONT" (iOS, OS X, tvOS) and "... SAN FRANCISCO COMPACT FONT" (watchOS). Only these two agreements are on the page | EA1371, 2/24/2016 | verified (read today) |
| **SF Pro download** | `https://devimages-cdn.apple.com/design/resources/download/SF-Pro.dmg` (Last-Modified 2026-12-03), installer package, `Resources/English.lproj/License.rtf`: "LICENSE AGREEMENT FOR THE APPLE SF PRO FONT, For iOS, iPadOS, macOS and tvOS application uses only" | EA1761, 5/20/2021 | verified (dmg downloaded, unpacked and read today). This is the licence you accept on install, and the current one for SF Pro |
| SF Mono and New York downloads | `.../SF-Mono.dmg`, `.../NY.dmg` (Last-Modified 2025-07-10), same path. "For iOS, iPadOS, macOS, tvOS and watchOS application uses only" | EA1758 (SF Mono), EA1757 (New York), both 5/20/2021 | verified (read today). Operative clauses 2A/2B are word for word the same as the SF Pro text apart from the platform list |

Not read: the SF Compact, SF Arabic, SF Armenian, SF Georgian, SF Hebrew downloads (only the SF Compact text on the web page). Their licences are unverified; the original statement "the same licence governs these" was wrong as phrased: each font has its own agreement (verified for SF Pro, SF Mono, New York), with the same operative clauses.

**Decisive clauses.** All four quotes below are from the SF Pro download text (EA1761). The web-page text (EA1371) is the same in these clauses except the platform list ("Apple's iOS, OS X or tvOS"); the download text adds in 2.A: "Your use of the Apple Font shall also be subject to any specific use restrictions with respect thereto as set forth in the Apple Font or Apple's Human Interface Guidelines." Verified word for word today (straight apostrophes used here; the source uses curly ones):

> "you may use the Apple Font solely for creating mock-ups of user interfaces to be used in software products running on Apple's iOS, iPadOS, macOS or tvOS operating systems, as applicable."  (SF Pro, 2.A. The original doc quoted the 2016 web-page version, "iOS, OS X or tvOS operating systems", which is still on the web page but older.)

> "You may use this Apple Font only for the purposes described in this License and only if you are a registered Apple Developer, or as otherwise expressly permitted by Apple in writing."  (2.A; the original quote cut off the last clause.)

> "do not permit you to, and you agree not to, install, use or run the Apple Font for the purpose of creating mock-ups of user interfaces to be used in software products running on any non-Apple operating system or to enable others to do so. You may not embed the Apple Font in any software programs or other products. Except as expressly provided for herein, you may not use the Apple Font to, create, develop, display or otherwise distribute any documentation, artwork, website content or any other work product."  (2.B; the original elided "Except as expressly provided for herein," with "...", which hid an exception that matters: the licence does grant the 2.A right to show the font in screenshots and mock-ups.)

> "You may not rent, lease, lend, trade, transfer, sell, sublicense or otherwise redistribute the Apple Font in any unauthorized way."  (2.B; original had a lower-case "you".) The same paragraph also says "(i) only one user may use the Apple Font at a time, and (ii) you may not make the Apple Font available over a network where it could be run or used by multiple computers at the same time."

Also in 2.A (SF Pro): "The foregoing right includes the right to show the Apple Font in screen shots, images, mock-ups or other depictions, digital and/or print, of such software products running solely on iOS, iPadOS, macOS or tvOS." Section 4: the licence ends if "you are no longer a registered Apple Developer". Section 2.C bars copying, modifying and creating "derivative works of the Apple Font".

Note: the SF Pro licence does not list visionOS or watchOS, although the HIG says SF Pro is the system font in visionOS (verified; gap, see Open questions).

Plain reading (author's reading, not legal advice):

| Question | Answer | Basis |
|---|---|---|
| Can a third-party library bundle SF Pro in an npm package? | **No** (redistribution + embedding barred) | verified clauses 2.B ("may not embed", "otherwise redistribute"); the conclusion is the author's reading |
| Can a web page serve SF Pro via `@font-face` / CDN? | **No** ("website content", "make available over a network") | verified clauses 2.B; reading |
| Can SF Pro be shipped inside an Electron/Tauri app? | **No** ("embed ... in any software programs") | verified clause 2.B; reading |
| Can the library reference the *installed* system font (`system-ui`, `-apple-system`, `local("SF Pro")`)? | **Yes in practice**: no file is distributed; the OS supplies the font. Apple's own HIG tells devs to use system APIs | HIG "use ... constants ... to access all system fonts" verified; that this is licence-safe is the author's reading and the licence says nothing explicit about referencing an installed font. `local("SF Pro")` by name: unverified |
| Can designers use SF Pro for Figma mock-ups of Apple-platform apps? | Yes if registered Apple Developer (mock-ups only) | verified clause 2.A; note the licence lists iOS, iPadOS, macOS, tvOS only (not visionOS/watchOS) |
| Can SF Pro be used for non-Apple targets, even in mock-ups? | **No** | verified clause 2.B ("any non-Apple operating system") |
| Can a library ship an Electron app on macOS that displays SF via `system-ui`? | Not addressed by the text; the font is not distributed | unverified (counsel question) |

Also: the licence is aimed at designers; the library should reference the system font by keyword only and never `src: url()` an SF file (author recommendation). Corrected: the Apple fonts page offers SF Mono, New York, SF Compact and the SF script fonts, but each has its own agreement (see the table above), not "the same licence".

### 2.2 Alternatives for non-Apple platforms

Status of this section, checked 2026-12-13. Licence column: verified from the project repo licence (GitHub API `license.spdx_id`) and the npm registry `license` field (https://registry.npmjs.org/<package>/latest). "Variable" and axes: verified from the file lists of the Fontsource variable packages on jsDelivr (https://data.jsdelivr.com/v1/package/npm/@fontsource-variable/<name>@<version>/flat) which is secondary for the upstream font itself. "Closeness to SF Pro" and "Notes" columns are the author's visual judgement or from memory: unverified, no source.

Facts verified for Inter and Geist: Inter site https://rsms.me/inter/ (SIL OFL 1.1; nine named weights Thin 100 to Black 900; optical size "text" to "display"; features `tnum` "Tabular numbers", `cv11` "Single-story a", `ss03` "Round quotes & comma" all on the page); latest GitHub release rsms/inter v4.1 (2024-11-16, asset `Inter-4.1.zip`); npm `@fontsource-variable/inter` 5.3.2 (OFL-1.1, published 2026-12-12), `inter-ui` 4.1.1. Geist site https://vercel.com/font (OFL 1.1; Geist Sans and Geist Mono 9 weights each; the page also lists Geist Serif and Geist Pixel); GitHub vercel/geist-font v1.10.0 (2026-12-10); npm `geist` 1.10.0 ships variable files (`Geist-Italic[wght].ttf`, `GeistMono-Variable.ttf`) and `@fontsource-variable/geist` 5.3.1 exists.

| Font | Licence | Variable | Closeness to SF Pro | Notes |
|---|---|---|---|---|
| **Inter 4** (v4.1) | OFL 1.1 (verified) | Yes, `wght` and `opsz` (verified: Fontsource package has separate `opsz` and `wght` files) | Closest widely used. Very similar proportions and x-height. Differences: terminals, "a", "t", numerals, a bit wider (unverified, author judgement) | Has optical sizing like SF (verified: opsz axis); tabular nums, `cv11` single-storey a, `ss03` round quotes (verified on rsms.me). Size claim corrected: the original "~300 KB variable woff2 full" is unverified; the latin-subset `opsz` woff2 in the Fontsource package is 72,920 bytes and the latin `wght` one is 48,368 bytes (verified via jsDelivr file list); the full-glyph file size was not measured |
| **Geist Sans** (v1.10.0) | OFL 1.1 (verified) | Corrected: variable files exist (verified, see above), weight axis `wght`; original said "variable status not confirmed" | Geometric, a bit more "tech/Swiss", less like SF (unverified, author judgement) | Geist Mono companion verified (variable `GeistMono-Variable`) |
| Roboto / Roboto Flex | Corrected: Roboto 3 (googlefonts/roboto-3-classic v3.016, 2026-06-17) is OFL-1.1 (verified); the original "Apache 2.0" applies to older Roboto releases (unverified). Roboto Flex (v3.200) OFL-1.1 (verified) | Flex yes (verified: axes `wght`, `wdth`, `opsz`, `slnt`, `grad` and more in the Fontsource package) | Android look, not Apple (author judgement) | "Native on Android anyway" unverified (see 1.6) |
| Segoe UI Variable | unverified: no Microsoft licence text was found; the Microsoft typography page does not state redistribution terms (https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography). The "not redistributable" claim is unverified; "Selawik" is Microsoft's open-source (OFL-1.1, verified, https://github.com/microsoft/Selawik) font "metrically compatible with Segoe UI, intended for apps on other platforms" (verified on the same page) | Yes: weight 100-700 and optical size 8-36 pt axes (verified, same page) | Windows native look | Correction: do not assume `system-ui` gives it on Windows (see 1.6) |
| Figtree, Albert Sans, Public Sans, Manrope | OFL-1.1 (verified, npm) | Yes, `wght` (verified) | Neutral grotesques, looser match (author judgement) | Minor |
| Rounded (for SF Pro Rounded): Nunito, Quicksand, M PLUS Rounded 1c, Varela Round | OFL-1.1 (verified, npm Fontsource packages) | Nunito and Quicksand yes (`wght`, verified); M PLUS Rounded 1c and Varela Round only static Fontsource packages found (secondary) | Approximate only (author judgement) | "Real SF Rounded has no free twin" is unverified opinion |
| Mono (for SF Mono): JetBrains Mono, Geist Mono, IBM Plex Mono, Cascadia Mono | OFL-1.1 (verified, npm Fontsource) | JetBrains Mono and Geist Mono variable (`wght`, verified); IBM Plex Mono and Cascadia Mono static packages only (secondary) | Similar in feel, not same (judgement) | Menlo/Consolas as system fallbacks: unverified |
| Serif (for New York): Source Serif 4, Newsreader, Literata | OFL-1.1 (verified, npm Fontsource) | Yes, `wght` and `opsz` (verified: `opsz` files exist for all three) | Reading-serif with optical size; approximate (judgement) | |

### 2.3 Font story options (consuming app owns the choice; library still needs a story)

| Option | What the library does | Pros | Cons |
|---|---|---|---|
| **A. Tokens + system stack only (no font files)** | Ships `--hig-font-*` custom properties with the stacks in 1.6; apps override one variable | Zero bytes, zero licence risk, true SF on Apple, native on Windows/Android | Windows/Linux look differs (Segoe/Roboto/Noto); metrics drift from the design |
| **B. A + optional sibling package `@scope/fonts-inter`** | Separate opt-in package re-exporting Inter variable via Fontsource-style `@font-face`, with `size-adjust`/`ascent-override` to match SF metrics | Consistent look on non-Apple; OFL is clear; app can skip it | Extra package to maintain; size "~100-300 KB" is unverified (latin subset woff2 is 49-73 KB, see 2.2); non-Apple look is "Inter" not SF |
| **C. A + documented recipe only** | Docs show how an app adds Inter/Geist and sets `--hig-font-sans`; no package | Lowest maintenance | Each app repeats work; inconsistent results |

Mechanics common to all (author reasoning on top of the verified facts in 1.6; the 2.3 option table itself is a design proposal, not a sourced fact): with `system-ui` first, Apple devices get real SF (secondary, see 1.6) but Windows/Linux get whatever the engine reports as system font, not necessarily Segoe/Noto (corrected, see 1.6). To get "SF on Apple, Inter elsewhere" with CSS only, list `-apple-system` first, then `"Inter"`, then `system-ui`. `-apple-system` is honoured by WebKit (verified, WebKit post) and by Firefox on macOS (verified, BCD); whether Chromium/Electron on macOS honours it is unverified (the Chromium source has `BlinkMacSystemFont` instead), so test it, or list `BlinkMacSystemFont` too (unverified how that interacts with the Inter fallback). Otherwise the app sets a platform class at runtime. A `@font-face` fallback with `size-adjust`/`ascent-override` reduces layout shift.

---

## 3. SF Symbols (HIG)

Status: verified. HIG data: https://developer.apple.com/tutorials/data/design/human-interface-guidelines/sf-symbols.json (human page https://developer.apple.com/design/human-interface-guidelines/sf-symbols ; change log last entry 2025-07-28, "SF Symbols 7"). App page https://developer.apple.com/sf-symbols/ , checked today: offers "SF Symbols 27" (27.3 beta also), "over 7,000 symbols", "nine weights and three scales", "localized designs for over 20 international scripts", "Requires macOS Sonoma or later" (verified).

| Aspect | Facts (all rows verified against sf-symbols.json) |
|---|---|
| Weights | 9, matching SF weights Ultralight-Black |
| Scales | Small, Medium (default), Large (relative to SF cap height) |
| Rendering modes | **Monochrome**, **Hierarchical** (one colour, opacity per layer: primary/secondary/tertiary), **Palette** (2+ colours), **Multicolor** (intrinsic colours). Gradient rendering added in SF Symbols 7 |
| Variable color | Layers receive colour at value thresholds (0-100%); some layers can opt out |
| Variants | Outline (default), fill, slash, enclosed (circle/square/rectangle) and combinations; localised script variants (RTL/Arabic/Hebrew/Thai/CJK...). Tab bars prefer fill, toolbars outline |
| Custom symbols | Template export, layer annotation, negative side margins |
| Copyrighted symbols | Some show Apple products; can be displayed but not customised |

**Animation effects**

Status of the "Effect" and "Behaviour" columns: verified against sf-symbols.json "Animations" (all 12 HIG entries present: Appear, Disappear, Bounce, Scale, Pulse, Variable color, Replace, Magic Replace, Wiggle, Breathe, Rotate, Draw On / Draw Off) and against the framework index https://developer.apple.com/tutorials/data/documentation/symbols.json (which lists Appear, Bounce, Disappear, Pulse, Scale, Variable Color, Replace, Breathe, Rotate, Wiggle, Draw On, Draw Off symbol effects, and `NSSymbolMagicReplaceContentTransition`; no effect is missing from the doc). "Web-reproducible with SVG?" column: author judgement, unverified (no source can verify it). Exceptions: "variable draw" is verified on the app page ("Variable Draw leverages Draw annotation"), not in the HIG text; "Apple's version uses variable-width strokes" is unverified; the HIG says only that Draw "draws the symbol along a path through a set of guide points".

| Effect | Behaviour | Web-reproducible with SVG? |
|---|---|---|
| Appear / Disappear | Gradual emerge / recede | Yes: opacity + scale |
| Bounce | Elastic scale up or down, returns to start; plays once | Yes: spring on scale/translate |
| Scale | Persistent size change (selection feedback) | Yes |
| Pulse | Opacity varies; only annotated layers (or all) | Yes: layer opacity |
| Variable color | Layer opacity in sequence; cumulative or iterative; autoreverse; open/closed loop | Yes if icon has separable layers (waves, bars) |
| Replace | Down-up, Up-up, Off-up scale transitions between arbitrary symbols | Yes: crossfade + scale |
| Magic Replace | Smart morph between *related* symbols (slash draws on/off, badge appear); falls back to down-up | Hard: needs matching path structure; doable per icon pair with morph |
| Wiggle | Back-and-forth along an axis | Yes: rotate/translate keyframes |
| Breathe | Opacity + size loop | Yes |
| Rotate | Whole symbol or by layer (fan blades) | Yes: needs layer separation |
| Draw On / Draw Off (SF Symbols 7+) | Path drawn along guide points; whole, by layer, individually; variable draw | Yes for stroke icons (`stroke-dashoffset`); Apple's version uses variable-width strokes, so look differs |

Guidance: use animation judiciously, each must have a purpose, match app tone (verified, sf-symbols.json, "Apply symbol animations judiciously", "Make sure that animations serve a clear purpose", "Consider your app's tone"). Reduce Motion: the HIG page does not mention it; see the unverified claim in 4.1.

### 3.1 SF Symbols licence

**Primary text now found (replaces the earlier forum-excerpt basis).** The licence shown when you install the SF Symbols app was read today from the official download: `https://devimages-cdn.apple.com/design/resources/download/SF-Symbols-27.dmg` (linked from https://developer.apple.com/sf-symbols/ ; Last-Modified 2026-12-03). The dmg was downloaded, unpacked, and the installer package's `Resources/English.lproj/License.rtf` read. Status: **verified (primary)**. It contains three agreements: "SOFTWARE LICENSE AGREEMENT FOR THE APPLE SF SYMBOLS APP" (marked EA1662, 9/6/2019), "LICENSE AGREEMENT FOR THE APPLE SAN FRANCISCO FONT" (EA1644, 9/6/2019) and "... SAN FRANCISCO COMPACT FONT" (EA1645, 9/6/2019). The app agreement is headed "For iOS, iPadOS, macOS, tvOS and watchOS application uses only". The public pages https://developer.apple.com/sf-symbols/ and the HIG JSON contain no licence text (verified); the HIG only says to "understand the terms and conditions for using SF Symbols, including the prohibition against using symbols — or images that are confusingly similar — in app icons, logos, or any other trademarked use" (verified, sf-symbols.json).

Verbatim clauses (SF Symbols app agreement; section numbers as in the text):

> "IMPORTANT NOTE: THE APPLE SOFTWARE IS TO BE USED SOLELY FOR CREATING USER INTERFACES TO BE USED IN SOFTWARE PRODUCTS RUNNING ON APPLE'S iOS, iPadOS, macOS, tvOS OR watchOS OPERATING SYSTEMS, AS APPLICABLE, AND IS SUBJECT TO THE SPECIFIC USE RESTRICTIONS SET FORTH HEREIN."

> 2.A "... you are granted a limited, non-transferable, non-exclusive license to install and use a reasonable number of copies of the Apple Software internally within your company or organization for the limited purpose of using Symbols from the Apple Software to create mock-ups of user interfaces to be used in software products running on the applicable Apple Platforms (as defined below)."  Also 2.A: "Your use of Symbols obtained from Apple's SF Font is limited to creating mock-ups of user interfaces for software products running on Apple's iOS, iPadOS, macOS and tvOS operating systems and your use of Symbols obtained from Apple's SF Compact Font is limited to creating mock-ups of user interfaces for software products running on Apple's iOS, iPadOS, macOS, tvOS and watchOS operating systems."

> 2.B (Templates) licence "for the limited purposes of: (i) generating Templates using the Apple Software; (ii) modifying or having modifications made to Templates generated by the Apple Software; (iii) using modified Templates to create mock-ups of user interfaces to be used in software products running on an Apple Platform; and (iv) incorporating and distributing such modified Templates in your software products running on the applicable Apple Platforms, provided that such modified Templates are incorporated into your software products exclusively through the use of Apple's Xcode application."

> 2.D "Except as expressly provided herein, Symbols and Templates may not otherwise be used, extracted, copied, modified, distributed, embedded or repackaged as content, images, samples, clip art, or similar assets."

> 2.E "You agree that you shall not use or incorporate the Symbols or any substantially or confusingly similar images into app icons, logos or make any other trademark use of the Symbols." and "The grants set forth in this License do not permit you to, and you agree not to, install, use or run the Apple Software, Symbols or Templates for the purpose of creating mock-ups of user interfaces to be used in software products running on any non-Apple operating system or to enable others to do so. You may not embed the Apple Software in any software programs or other products. Except as expressly provided for herein, you may not use the Apple Software to, create, develop, display or otherwise distribute any documentation, artwork, website content or any other work product." and "You may not rent, lease, lend, trade, transfer, sell, sublicense or otherwise redistribute the Apple Software in any unauthorized way."

> Section 4: rights terminate "(b) if you are no longer a registered Apple Developer".

Also 2.D permits distributing Templates and mock-ups to third-party "Agents" to assist in design or development, who must be told the Symbols and Templates may be "used only for software products that run on applicable Apple Platforms".

**Xcode and Apple SDKs Agreement, section 2.10 "System-Provided Images"** (verified, primary: https://www.apple.com/legal/sla/docs/xcode.pdf , document marked EA2002, 06/08/2026): "The system-provided assets (e.g., images, symbols) owned by Apple and documented as such in Apple's Human Interface Guidelines for iOS, watchOS, iPadOS, tvOS, macOS, or visionOS ("System-Provided Images") are licensed to You solely for the purpose of developing Applications for Apple-branded products that run on the system for which the image was provided." It also bars using them or "substantially or confusingly similar images into app icons, logos" and says use is "subject to any specific use restrictions ... as set forth in the Apple Software or Apple's Human Interface Guidelines." Checked and not found there: the words "SF Symbols". The Apple Developer Program License Agreement (https://developer.apple.com/support/downloads/terms/apple-developer-program/Apple-Developer-Program-License-Agreement-English.pdf) and the Apple Developer Agreement (https://developer.apple.com/support/downloads/terms/apple-developer-agreement/Apple-Developer-Agreement-20250318-English.pdf) contain neither "System-Provided Images" nor "SF Symbols" (searched the full text today).

Corrections to the earlier version of this section:
- The licence excerpt previously taken from the Apple Developer Forums (https://developer.apple.com/forums/thread/739523, original post October 2023 by a forum user, not Apple staff; verified) is genuine but incomplete: the primary text has the same sentence plus ", AND IS SUBJECT TO THE SPECIFIC USE RESTRICTIONS SET FORTH HEREIN" and an "IMPORTANT NOTE:" prefix. The Apple staff reply was exactly: "Hi, thank you for pointing this out. We will pass this along internally and see if we can get additional clarification on this." The thread's point (visionOS missing from the list) still holds in the primary text today: the SF Symbols app agreement lists iOS, iPadOS, macOS, tvOS, watchOS, not visionOS.
- The Hacker News quote (https://news.ycombinator.com/item?id=26484456, comment by sorenjan, 2021-03-16) is not from the licence. It quotes the HIG SF Symbols page of 2021. The current HIG JSON no longer contains "system-provided images" (searched today, 0 matches in sf-symbols.json). The sentence it quoted ("All SF Symbols shall be considered to be system-provided images as defined in the Xcode and Apple SDKs license agreements") is therefore not currently documented on the HIG page; section 2.10 above ties "System-Provided Images" to what the HIG documents "as such". Whether SF Symbols currently fall under 2.10 is an open question (added below).

Related Apple text (verified, read today): Apple Design Resources licence https://developer.apple.com/support/downloads/terms/apple-design-resources/Apple-Design-Resources-License-20230621-English.pdf (For macOS, iOS, watchOS, tvOS, and/or visionOS Application Uses): "You may not embed the Apple Design Resources in any software programs or other products." (2.B, verbatim.) It also says "The Apple San Francisco font is subject to a separate license agreement." Whether a newer Design Resources licence exists was not determined (unverified).

Plain reading (author's reading, not legal advice): the licence text above supports the original conclusion. SF Symbols are licensed for creating mock-ups and, via Xcode-incorporated modified Templates, for software products on Apple Platforms; they may not otherwise be "distributed, embedded or repackaged as content, images, samples, clip art, or similar assets" (2.D), may not be used for non-Apple operating systems (2.E), and the Templates route is limited to products "running on the applicable Apple Platforms" and "exclusively through the use of Apple's Xcode application" (2.B(iv)). A web component library that exports or ships SF Symbol SVGs/glyphs to run on Windows/Linux/Android/web is **outside** that; so is redistributing exported SVGs in an npm package. Using the symbols in an Electron app on macOS is a grey zone: the product would run on macOS, but the Xcode-only incorporation condition in 2.B(iv) and the "embed" ban in 2.E point against it; counsel needed (open question 8). "Apple's own system-provided images through `<img src>` are not available to web content" (original claim) is unverified: no source says how system images behave in web content. Conclusion: **do not ship SF Symbols or traced copies**. The visual language ("looks like") is a separate legal topic; avoid exact traces (author advice; the licence only bars "substantially or confusingly similar images" in app icons, logos and trademark use, 2.E).

---

## 4. Icon alternatives

How checked (2026-12-13): licence = GitHub licence API plus the licence file in the repo or npm package, and the npm registry `license` field (https://registry.npmjs.org/<package>/latest); counts = SVG file counts from the npm package file lists on jsDelivr (https://data.jsdelivr.com/v1/package/npm/<package>@<version>/flat), which count files, not necessarily distinct icons (secondary) unless a project page states its own number (verified, as noted). "Closeness to SF Symbols" and "Notes" are the author's visual judgement or memory: unverified.

| Set | Licence | Count | Weights/styles | Closeness to SF Symbols | Notes |
|---|---|---|---|---|---|
| **Lucide** (`lucide` 1.91.0, published 2026-12-12) | ISC (verified: repo LICENSE, "ISC License", plus MIT notice for the icons derived from Feather; site "Released under the ISC License"; GitHub API reports NOASSERTION because of the dual text) | Corrected from "~4,000" to **2,509** SVGs in `lucide-static` 1.91.0 (secondary). The site shows no total; its category sum 4,079 double counts (verified, https://lucide.dev/icons/) | One style; stroke 2px default (verified on site); width adjustable (customizer on site) | Medium (author judgement; the "24px grid" claim: site shows default size 24px only, grid unverified) | SVG is stroke-based so draw animation is easy (reasonable, unverified). "Web-component package exists (`lucide`)": unverified; npm describes `lucide` as "a Lucide icon library package for web and javascript applications" |
| **Phosphor** (`@phosphor-icons/core` 2.1.1, published 2024-03-29) | MIT (verified: GitHub, npm) | **1,512 icons x 6 weights** = 9,072 SVGs (secondary, file list `assets/{thin,light,regular,bold,fill,duotone}` each 1,512). The project homepage README says "1,248 icons and counting" (stale, verified), the original "~1,500" is right | 6 (verified, homepage README: Thin, Light, Regular, Bold, Fill, Duotone) | "Best weight story": author judgement; note it has 6 weights, SF has 9 | Friendly rounded corners (unverified). Last package release over 2 years old (verified) |
| **Tabler** (`@tabler/icons` 3.57.0, published 2026-12-10) | MIT (verified: GitHub, npm, site) | **6,934** (verified, site "Icons: 6934"; file list agrees: 5,561 outline + 1,373 filled) | Outline + filled (verified) | Medium-low (judgement) | "stroke width adjustable": unverified |
| **Ionicons 8** (`ionicons` 8.1.1, published 2026-11-19) | MIT (verified) | README says "1,300 icons" (verified); package has 1,357 SVGs = 515 base, 421 outline, 421 sharp (secondary) | Corrected: three styles in the package, base (filled), outline and sharp. The original "outline, filled ("sharp")" merged two of them. README mentions Material Design and iOS design versions (read truncated, secondary) | Medium (judgement) | Ionic-maintained (verified: repo `ionic-team/ionicons`); npm keywords include "web component" |
| **Heroicons 2.2** (`heroicons` 2.2.0, published 2024-11-18) | MIT (verified) | Corrected from "~300 x 4": 324 outline + 324 solid (24 px), 324 solid mini (20 px), 316 solid micro (16 px) (secondary, file list) | 4 sets (outline, solid, mini, micro) | Low-medium (judgement) | Tailwind Labs (verified by repo owner `tailwindlabs`) |
| **Framework7 Icons 5** (`framework7-icons` 5.0.5, published 2021-10-12; last repo commit 2025-03-03) | **MIT** (verified: repo LICENSE "The MIT License (MIT) Copyright (c) 2016 Vladimir Kharlampidi"; README and https://framework7.io/icons/ say "licensed under MIT") | 1,252 SVGs in `svg/` incl. `_fill` variants (secondary); neither the site nor README states a count | Font (`Framework7Icons-Regular` woff2/woff/ttf per README, verified) plus SVG files; README calls it "The premium and free iOS-icons font" | High resemblance (author judgement) | **Derivation from SF Symbols: could not be verified either way.** README, LICENSE and the site do not mention SF Symbols, Apple or any source of the glyphs. An open GitHub issue asks exactly this ("These icons are really similar to Apple SF symbols, is it authorized to use them for an Android app?", https://github.com/framework7io/framework7-icons/issues/36); the only reply is a user asking "Why wouldn't it be safe to use them?"; no maintainer answer. An MIT label does not settle whether the shapes are Apple-derived. "Premium and free": the README does not say what is premium. Library is largely dormant (verified dates) |
| **Material Symbols** (`material-symbols` 0.51.0, published 2026-12-11; community packaging by `marella`) | Apache-2.0 (verified: npm, google/material-design-icons repo, Google docs "Apache License Version 2") | Corrected from "~3,000 glyphs": Google docs say "over 2,500 icons" / "2,500 glyphs" (verified, https://developers.google.com/fonts/docs/material_symbols). Google's Fonts metadata endpoint lists 6,148 entries; how that maps to icons is unverified | Variable font axes (verified, Google docs): weight 100 to 700, fill, grade, optical size 20dp to 48dp; styles outlined, rounded, sharp (verified: npm package font files) | Medium (judgement). Claim "the only set with variable weight/fill axes": unverified | Android/Google look |
| Remix Icon (`remixicon` 4.9.1, published 2026-01-29) | **Corrected: not Apache 2.0.** The npm `license` field says Apache-2.0 but the `License` file shipped inside the same 4.9.1 package (and on GitHub main) is "Remix Icon License v1.0, Version 1.0 - January 2026" with restrictions: no standalone icon-pack sales (3.1), no use "to create, distribute, or sell a competing icon library or icon set" (3.2), no logo/brand-identity use (3.3). GitHub API: NOASSERTION. Use is allowed in products where icons are not the primary value (2.1, 2.3). Which text governs: unverified, ask counsel | 3,229 SVG files = 1,539 line + 1,539 fill + 151 other (secondary); ~1,689 distinct names | line/fill | Low-medium (judgement) | |
| Bootstrap Icons (1.13.2, published 2026-10-08) | MIT (verified) | README: "over 2,000 icons" (verified); 2,078 SVGs of which 670 `-fill` (secondary) | regular, fill | Low-medium (judgement) | |
| Fluent System Icons (`@fluentui/svg-icons` 1.1.348, published 2026-12-09) | MIT (verified) | Corrected from "~5,000": **3,184 distinct icon names**, 22,143 SVG files (secondary; one file per size and style) | regular, filled, light, color (verified, file names); sizes 10, 12, 16, 20, 24, 28, 32, 48 (verified, file names; original "10-48" ok) | Medium; native-Windows feel (judgement) | Size-specific drawings (verified: one file per size) |
| Iconoir (7.12.2), Radix Icons (`@radix-ui/react-icons` 1.3.2), Octicons (`@primer/octicons` 19.43.0) | MIT (verified: GitHub, npm) | Iconoir README "1,600+ icons", package has 1,383 regular + 288 solid SVGs; Octicons 786 SVGs across sizes 12/16/24/48/96 (secondary); Radix: no SVG files in the package, count unverified. The original "smaller" is not accurate for Iconoir (about 1,670 files) | Iconoir regular + solid; "one weight" is unverified for all three | Low (judgement) | |

Takeaways (author's judgement; the SF Symbols facts in brackets are verified in section 3, set facts in the table above): no free set equals SF Symbols (9 weights x 3 scales x layers x 4 modes, verified for SF Symbols; "no free set equals it" is judgement). **Phosphor** (weights, duotone) and **Lucide/Tabler** (stroke-based, easiest to animate) are the practical candidates. A hybrid is possible: a minimal in-house subset of ~50-100 glyphs the components themselves need (chevron, check, xmark, plus, magnifier, ellipsis, etc.) drawn originally in a SF-like style, plus an icon-registry API so apps bring their own set.

### 4.1 Reproducing SF-Symbols-style animation for SVG icons

Status: the technique table is author design analysis (unverified as engineering claims; no source). Checked today and corrected where a number or support claim could be tested: CSS `linear()` easing is supported in Chrome 113, Edge 113, Firefox 112, Safari 17.2 (verified, MDN browser-compat-data 8.1.13, https://unpkg.com/@mdn/browser-compat-data/data.json); the CSS `d` property: Chrome 52, Edge 79, Firefox 97, **Safari not supported** ("The property parses, but has no effect", verified, same data); `prefers-reduced-motion`: Chrome 74, Edge 79, Firefox 63, Safari 10.1 (verified, same data). Package licences and versions from https://registry.npmjs.org (verified): `@lottiefiles/dotlottie-web` 0.83.2 MIT, `lottie-web` 5.13.0 MIT, `@rive-app/canvas` 2.59.0 MIT, `motion` 15.0.2 MIT.

| Technique | Good for | Weaknesses | Size/Runtime |
|---|---|---|---|
| **CSS/WAAPI on SVG layers** (transform, opacity, `stroke-dashoffset` with `pathLength=1`) | Bounce, scale, pulse, breathe, wiggle, rotate, appear/disappear, variable color, draw on/off, replace (crossfade) | Needs icons authored with separable `<g>`/`<path>` per layer. Springs via CSS `linear()` easing or WAAPI keyframes (no true physics, but `linear()` fakes spring well) | Zero runtime |
| **Stroke dash draw** | Draw On/Off for stroke icons | Fill-only (solid) glyphs cannot draw; width is constant (Apple varies) | Zero runtime |
| **Path morphing** (equal-point-count paths; or Flubber/KUTE/GSAP MorphSVG) | Magic Replace-like transitions (play/pause, menu/close, slash on/off) | Needs point-compatible paths; authoring cost per icon pair. Native CSS `d: path()` is a property in Chrome/Edge/Firefox 97+ but not supported in Safari (verified, see above); whether the `d` value interpolates smoothly in each engine is unverified | Small JS or none |
| **Springs via JS** (Web Animations + spring solver, e.g. a ~1 KB solver or `motion`/framer-motion `animate`) | Bounce with real overshoot, scale, "tap" feedback | Extra runtime unless tiny | ~1-5 KB |
| **Lottie / dotLottie** (`@lottiefiles/dotlottie-web` 0.83, MIT; lottie-web MIT) | Designer-authored, complex or multicolor pieces | Per-icon JSON, runtime size corrected: the dotLottie package ships a 1,225,695-byte `dotlottie-player.wasm` plus a 161,008-byte `index.js`, and `lottie-web` `lottie.min.js` is 589,097 bytes (all uncompressed, verified via jsDelivr file lists; compressed sizes unmeasured, so the original "50-200+ KB" is unverified and probably low), colour theming limited, text/cursor hit-testing weak, hard for hundreds of icons, not themable with `currentColor` natively | Heavy |
| **Rive** (`@rive-app/canvas` 2.59, MIT runtime) | Interactive state machines (hover, toggle) | wasm runtime: `rive.wasm` is 2,409,682 bytes uncompressed in `@rive-app/canvas` 2.59.0 (verified via jsDelivr; the original "~150+ KB" is unverified and probably low for the uncompressed file), authoring in Rive editor, assets are binary, canvas not SVG (no `currentColor`, no DOM a11y) | Heavy |

Recommendation (for the owner to confirm): **declarative SVG layers + CSS/WAAPI as the core**, with per-icon metadata (layer ids, draw order) and a small preset layer (`bounce`, `pulse`, `wiggle`, `rotate`, `breathe`, `variable-color`, `draw`, `replace`). Add path-morph only for a handful of hero icons (Magic Replace pairs). Lottie/Rive only as an opt-in escape hatch for apps, not a core dependency. Honour `prefers-reduced-motion` (supported in all three engines, verified above). "Apple also tones animations down under Reduce Motion": unverified (not in the HIG SF Symbols page).

---

## Open questions (owner decides)

1. **Font story**: Option A (system stack only), B (A + optional Inter package) or C (docs recipe)? Is `system-ui` first, or Inter first on non-Apple?
2. **Platform metrics**: do components follow iOS sizes (17 pt body) or macOS sizes (13 pt body), or switch per a theme/attribute (and who picks it)?
3. **Dynamic Type equivalent**: rem only, or an extra `--hig-text-scale` knob? Apple's non-linear per-style steps vs one multiplier?
4. **Tracking**: ship the per-size SF Pro tracking curve as tokens (needed for the Apple look on non-Apple fonts only? On Apple, the system applies it automatically; whether Chromium on macOS applies it for `system-ui` needs testing)?
5. **Icon source**: which set is the default (Phosphor, Lucide, own subset), or none (bring your own, library only defines an icon API)?
6. **Is Framework7 Icons acceptable** given it closely mimics SF Symbols (MIT licensed, but similarity risk)?
7. **Animation scope**: CSS/WAAPI presets only, or also path-morph, or an adapter for Lottie/Rive?
8. **Legal**: who confirms the SF font/Symbols reading (counsel)? Is "Electron on macOS using SF Symbols" ever to be allowed?
9. **Rounded/serif/mono**: ship a design for `ui-rounded`/`ui-serif`/`ui-monospace` with fallbacks, or only the sans?
10. **Testing targets**: confirm which WebViews must pass (WKWebView, WebView2, WebKitGTK, Electron Chromium) for font-keyword behaviour (items marked unverified in 1.6 need a test page).

Added by the 2026-12-13 fact-check (not decided, for the owner):

11. **SF Pro licence platform list**: the current SF Pro licence (EA1761) names iOS, iPadOS, macOS and tvOS only, while the HIG calls SF Pro the visionOS system font; the SF Symbols app licence names watchOS but not visionOS. Does counsel read mock-up use for visionOS as covered, and does it matter for this project?
12. **Do SF Symbols currently count as "System-Provided Images"?** Xcode and Apple SDKs Agreement 2.10 covers assets "documented as such in Apple's Human Interface Guidelines", but the current HIG SF Symbols page no longer contains that sentence (it did in 2021). Which regime governs symbols already compiled into an app, and does either reach a non-Xcode build (Electron, Tauri)?
13. **Templates "exclusively through the use of Apple's Xcode application"** (SF Symbols app licence 2.B(iv)): does this rule out any use of modified Templates in Electron/Tauri apps on macOS, or only distribution outside Xcode? Related to question 8.
14. **Remix Icon licence**: npm `license` says Apache-2.0, the shipped `License` file is "Remix Icon License v1.0" with restrictions. Only relevant if Remix is considered; which text governs?
15. **Framework7 Icons derivation**: no statement of origin exists and the open issue (#36) has no maintainer answer. Can anyone from the project (or counsel) confirm or rule out derivation from SF Symbols, or is the similarity risk simply accepted or avoided (question 6)?
16. **`system-ui` on Windows/Linux/Android and Chromium on macOS**: resolution to specific families, `-apple-system` vs `BlinkMacSystemFont` in Chromium, automatic optical sizing and tracking for `system-ui` in Chromium, and `ui-*` in WebKitGTK are unverified. One test page per engine would settle it (extends question 10).
17. **macOS tracking table points column** differs from iOS at 52 and 53 pt (probably an Apple transposition). Use only the 1/1000 em column?
18. **Newer Apple Design Resources licence**: only the 2023-06-21 text was read; confirm whether a newer version exists.

---

## Verification log (2026-12-13)

Method: all Apple pages and JSON fetched 2026-12-13; licence texts read from the downloadable installers (`devimages-cdn.apple.com/design/resources/download/*.dmg`, unpacked locally: disk image, installer package, `Resources/English.lproj/License.rtf`) and from `https://www.apple.com/legal/sla/docs/xcode.pdf`; package data from registry.npmjs.org and data.jsdelivr.com; repo licences via the GitHub API. Result words: confirmed / corrected from X to Y / could not verify. "Source" is the primary URL unless marked secondary.

**Typography (HIG JSON: https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)**

| # | Item | Result |
|---|---|---|
| 1 | Default and minimum sizes, 5 platforms | confirmed |
| 2 | iOS Large text styles, 11 rows x 4 fields | confirmed |
| 3 | macOS text styles, 11 rows x 4 fields | confirmed |
| 4 | Dynamic Type Body, Large Title, Footnote, Caption 2 for xSmall to AX5 (12 settings x 4 styles x size and leading = 96 values) | confirmed |
| 5 | Body ratios (size/17) | confirmed (recomputed) |
| 6 | Tracking SF Pro, 14 rows | confirmed |
| 7 | Tracking SF Pro Rounded, 14 rows | confirmed |
| 8 | Tracking New York, 13 listed rows | confirmed |
| 9 | New York 60 pt row (-15) | corrected from "HIG row" to "no HIG row; neighbours 58 and 62 are -15" |
| 10 | "80+" New York -16 | corrected from "-16 at 80+" to "-16 to 160 pt, -17 at 180-200, -18 at 220-260" |
| 11 | macOS tracking same as iOS SF Pro | corrected from "same values" to "same 1/1000 em values, points column differs at 52 and 53 pt" |
| 12 | Table heading mapping (SF Pro, Rounded, New York) | confirmed (by headings in the JSON, not order) |
| 13 | Tracking unit sentence quote | confirmed |
| 14 | Family facts: SF Pro, Compact, Mono, New York, script extensions (weights, widths, languages) | confirmed (https://developer.apple.com/fonts/) |
| 15 | HIG statements: don't embed fonts, tracking automatic, avoid light weights, dynamic optical sizes, no Dynamic Type on macOS, macOS font variants | confirmed |
| 16 | "1 pt = 1 CSS px", "browser default 16 px" | could not verify (secondary, common convention) |

**Web platform (MDN browser-compat-data 8.1.13; CSS Fonts 4 draft of 2026-12-03; Chromium source)**

| # | Item | Result |
|---|---|---|
| 17 | `system-ui` supported in all engines | confirmed (Chrome 56, Edge 79, Firefox 92, Safari 11) |
| 18 | `ui-sans-serif`, `ui-serif`, `ui-monospace`, `ui-rounded` Safari only | confirmed (Safari 13.1, iOS 13.4; none in Chromium/Firefox) |
| 19 | `-apple-system` is a WebKit-only alias | corrected from "WebKit-only" to "WebKit, and Firefox on macOS (since 43); Chromium unverified, its own alias is `BlinkMacSystemFont`" |
| 20 | `system-ui` = "Segoe UI (Segoe UI Variable on Win 11)" on Windows | corrected: Chromium uses the OS menu font (source), Microsoft says Segoe UI Variable must be named in CSS; exact family could not verify |
| 21 | `system-ui` on Linux = fontconfig default (Cantarell, Ubuntu, Noto, DejaVu) | could not verify (Chromium takes a platform-set family) |
| 22 | `system-ui` on Android = Roboto (or OEM) | corrected: Chromium uses Skia's default "sans-serif" family; Roboto could not verify |
| 23 | `font-optical-sizing` initial `auto` | confirmed (MDN); support Chrome 79, Firefox 62, Safari 13.1 confirmed |
| 24 | `-apple-system-body` follows Dynamic Type "on iOS only" | could not verify the "iOS only" part; the existence of `-apple-system-*` text-style values is confirmed (webkit.org/blog/3709) |
| 25 | On macOS, `system-ui` resolves to SF in Chromium, with automatic optical sizing | SF: secondary (web.dev); automatic opsz and tracking: could not verify |
| 26 | Tauri/Electron engine mapping | confirmed for Tauri (https://v2.tauri.app/reference/webview-versions/); Electron not rechecked |

**Font licensing (Apple installers, fonts page)**

| # | Item | Result |
|---|---|---|
| 27 | Licence text is on https://developer.apple.com/fonts/ under "Agreements and Guidelines" | confirmed (EA1371, 2/24/2016: SF and SF Compact only) |
| 28 | Quote 1 (mock-ups only, iOS, OS X, tvOS) | corrected from "iOS, OS X or tvOS" (2016 web page, still verbatim there) to "iOS, iPadOS, macOS or tvOS" (current SF Pro download, EA1761, 5/20/2021) |
| 29 | Quote 2 (registered Apple Developer) | confirmed; original omitted "or as otherwise expressly permitted by Apple in writing" |
| 30 | Quote 3 (non-Apple OS, embed, website content) | confirmed word for word; original "..." hid "Except as expressly provided for herein," |
| 31 | Quote 4 (rent, lease, redistribute) | confirmed (case of "You") |
| 32 | "Network" clause cited in plain-reading table | confirmed ("may not make the Apple Font available over a network") |
| 33 | "The same licence governs SF Mono, New York, SF Compact" | corrected from "same licence" to "separate agreements with the same operative clauses" (SF Mono EA1758, NY EA1757, 5/20/2021, read; SF Compact on web page; script fonts not read) |
| 34 | Plain-reading conclusions (no bundling, no web serving, no embedding in Electron/Tauri) | confirmed as a reading of the verified clauses; legal effect not verified |
| 35 | Referencing the installed system font by keyword is allowed | could not verify (licence silent; author reading) |

**SF Symbols licence**

| # | Item | Result |
|---|---|---|
| 36 | No public licence page; text only inside the app download | confirmed; text now read from SF-Symbols-27.dmg (agreement EA1662, 9/6/2019) |
| 37 | Forum excerpt (thread 739523) | corrected: genuine but incomplete (primary text adds ", AND IS SUBJECT TO THE SPECIFIC USE RESTRICTIONS SET FORTH HEREIN"); Apple reply text corrected to the full sentence |
| 38 | HN quote "system-provided images" as licence text | corrected: it is HIG text from 2021 and is no longer in the current HIG JSON |
| 39 | Xcode and Apple SDKs Agreement wording | found, quoted: section 2.10, EA2002 06/08/2026 |
| 40 | Apple Developer Program License Agreement / Apple Developer Agreement mention SF Symbols or System-Provided Images | not found in the full text (confirmed absent) |
| 41 | Apple Design Resources licence quote ("may not embed") | confirmed verbatim (2023-06-21 version); newer version not checked |
| 42 | HIG trademark sentence ("understand the terms and conditions ...") | confirmed (wording corrected: uses em dashes, "images that are confusingly similar") |
| 43 | Electron on macOS is a grey zone | could not verify; text adds a condition (Xcode-only incorporation) pointing against it |
| 44 | "System images through `<img src>` are not available to web content" | could not verify |

**SF Symbols facts and animation effects (sf-symbols.json, https://developer.apple.com/sf-symbols/, https://developer.apple.com/tutorials/data/documentation/symbols.json)**

| # | Item | Result |
|---|---|---|
| 45 | App page: SF Symbols 27, over 7,000 symbols, 9 weights, 3 scales, 20+ scripts | confirmed ("over 20 international scripts") |
| 46 | Weights, scales, 4 rendering modes, gradient in SF Symbols 7, variable color, variants, custom symbols, copyrighted symbols | confirmed |
| 47 | 12 animation effects and their behaviour descriptions | confirmed (no effect missing in either source) |
| 48 | "Variable draw" | confirmed on app page, not in HIG text |
| 49 | "Apple's Draw uses variable-width strokes" | could not verify |
| 50 | Web-reproducibility column | could not verify (author judgement) |

**Alternative fonts**

| # | Item | Result |
|---|---|---|
| 51 | Inter: OFL 1.1, weights 100-900, optical size, v4, features cv11/ss03/tnum | confirmed (rsms.me, GitHub v4.1) |
| 52 | Inter "~300 KB variable woff2 full" | could not verify; latin subset opsz file is 72,920 bytes |
| 53 | Geist: OFL 1.1, 9 weights | confirmed (vercel.com/font); "variable not confirmed" corrected to "variable files exist (npm geist 1.10.0)" |
| 54 | Roboto licence "Apache 2.0 / OFL" | corrected: Roboto 3 is OFL-1.1; Apache for older releases could not verify; Roboto Flex OFL-1.1 confirmed |
| 55 | Segoe UI Variable "not redistributable" | could not verify (no Microsoft licence text found) |
| 56 | OFL and variable status of Figtree, Albert Sans, Public Sans, Manrope, Nunito, Quicksand, JetBrains Mono, Geist Mono, Source Serif 4, Newsreader, Literata | confirmed (npm Fontsource, secondary for upstream); M PLUS Rounded 1c, Varela Round, IBM Plex Mono, Cascadia Mono OFL confirmed, variable not found |
| 57 | npm versions: `@fontsource-variable/inter` 5.3.2, `geist` 1.10.0 | confirmed |

**Icon sets (npm versions, licences, counts)**

| # | Item | Result |
|---|---|---|
| 58 | Versions: lucide 1.91, phosphor core 2.1.1, tabler 3.57, ionicons 8, heroicons 2.2, material-symbols 0.51, dotlottie-web 0.83, rive canvas 2.59 | confirmed (1.91.0, 2.1.1, 3.57.0, 8.1.1, 2.2.0, 0.51.0, 0.83.2, 2.59.0) |
| 59 | Lucide ISC | confirmed |
| 60 | Lucide count | corrected from "~4,000" to 2,509 SVGs |
| 61 | Phosphor MIT, ~1,500 x 6 weights | confirmed (1,512 x 6) |
| 62 | Tabler MIT, 6,934 | confirmed |
| 63 | Ionicons MIT, ~1,300; "outline, filled (sharp)" | MIT and count confirmed (1,357 SVGs); styles corrected from "outline, filled ('sharp')" to "base, outline, sharp" |
| 64 | Heroicons MIT, "~300 x 4" | corrected from "~300 x 4" to 324 / 324 / 324 / 316 |
| 65 | Framework7 Icons MIT | confirmed (LICENSE, README, site) |
| 66 | Framework7 Icons count "~1,000+" | corrected to 1,252 SVG files (secondary) |
| 67 | Framework7 Icons derived from SF Symbols | could not verify |
| 68 | Material Symbols Apache 2.0, axes | confirmed; count corrected from "~3,000" to "over 2,500" (Google) |
| 69 | "Only set with variable weight/fill axes" | could not verify |
| 70 | Remix Icon Apache 2.0 | corrected: shipped licence is "Remix Icon License v1.0" (restrictions); npm field says Apache-2.0 |
| 71 | Remix count "~3,000" | confirmed as files (3,229); ~1,689 distinct names |
| 72 | Bootstrap MIT, ~2,000 | confirmed (2,078 SVGs; README "over 2,000") |
| 73 | Fluent MIT, "~5,000", sizes 10-48 | MIT and sizes confirmed; count corrected from "~5,000" to 3,184 names (22,143 files) |
| 74 | Iconoir, Radix, Octicons MIT, "smaller", "one weight" | MIT confirmed; "smaller" corrected for Iconoir (about 1,670 files); "one weight" could not verify |
| 75 | "Web-component package exists (`lucide`)" | could not verify |

**Animation techniques (4.1)**

| # | Item | Result |
|---|---|---|
| 76 | CSS `linear()` easing | confirmed supported (Chrome 113, Firefox 112, Safari 17.2) |
| 77 | CSS `d: path()` works in Chromium/Safari | corrected: not supported in Safari (parses, no effect) |
| 78 | `prefers-reduced-motion` | confirmed supported |
| 79 | Lottie/dotLottie "50-200+ KB runtime", Rive "~150+ KB" | corrected: uncompressed dotLottie wasm 1.2 MB, Rive wasm 2.4 MB (compressed sizes not measured) |
| 80 | Lottie, Rive, motion MIT | confirmed |
| 81 | "Apple tones animations down under Reduce Motion" | could not verify |
| 82 (added 2026-12-13) | Platform skin by theme (s1.6) vs `pointer` media features (docs 01, 05) | not a factual conflict: two axes (skin = which metric set; density = touch vs pointer). `pointer`/`hover` media features supported Chrome 41 / Firefox 64 / Safari 9 (MDN BCD 8.1.13, https://developer.mozilla.org/en-US/docs/Web/CSS/@media/pointer). Which mechanism the library uses stays an owner decision (README Q1) |

Not checked: Segoe UI Variable family-name variants, SF Compact and script-font download licences, Electron's engine statement, and any behaviour on real Windows/Linux/Android devices (no test page was run).
