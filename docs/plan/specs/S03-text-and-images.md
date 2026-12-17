# S03 spec: Text and images

Task: [S03](../tasks/S03-text-and-images.md). Registry rows C0-05, C0-08, C0-13, C0-14, base B5. Items marked **Q1** to **Q8** were answered by the owner as decisions S03-a to S03-h (section 17).

## 1. Goal

Four tier 0 components, Lit, extending `GlassElement`: `glass-text`, `glass-image`, `glass-avatar` (extra, P18), `glass-kbd` (extra, P18), plus the abstract `GlassAvatarBase` (B5) that C9-04 monogram lockup will extend. None are form-associated, none fire custom events (P6).

## 2. Shared rules (all four)

| Rule | Value | Source |
|---|---|---|
| Files | `src/components/<name>/<name>.ts`, `.styles.ts`, `.stories.ts`; tests in `tests/components/<name>.test.ts` + `<name>-fixture.ts` (pilot practice) | G1-a, conventions §2 |
| Class / tag | `GlassText` `glass-text`, `GlassImage` `glass-image`, `GlassAvatar` `glass-avatar`, `GlassKbd` `glass-kbd`; `static tagName`; no register on import | G1-a, G1-b |
| Props | `@property() accessor`, kebab attributes, reflect only what CSS or a11y needs; no member named after a setting | G2-a, conventions §4 |
| Tokens | only `--glass-color/font/space/radius/size/width-*`; no hard-coded px, rem, hex | conventions §8 |
| Platform | text style tokens already switch under `:state(platform-ios|macos)` (metrics.generated.ts); components only pick the style | P1, P3 |
| Text sizing | every size from `--glass-font-*` tokens, so `textSizing` and `textScale` apply for free (rem when scalable, px when fixed) | Q15, G4b-a |
| Colour | `light-dark()` tokens; dark mode needs no extra rules | G4a |
| Increase Contrast | `GlassPreferencesController`; `:state(more-contrast)` | Q7, G24a-c |
| Forced colours | text and glyphs `CanvasText`, fills `Canvas` + 1 px `CanvasText` border where a shape must stay visible | conventions §16 |
| RTL | logical properties only; `resolveDirection` where JS needs it | conventions §13, §15 |
| Events | none of our own; `glass-image` re-dispatches native `load` / `error` (section 5.7) | P6 |
| SSR / no JS | conventions demand nothing. Slotted text of `glass-text` and `glass-kbd` shows before upgrade (light DOM). `glass-image` shows nothing before upgrade; documented | conventions §1 |
| Pre-upgrade properties | a property set before `define()` or before connect must win (Lit upgrade of instance props); tested per component | DoD |
| Words | the library ships no visible words, except per Q8 | G16b-a spirit |
| JSDoc | `@tagname`, `@slot`, `@csspart`, `@cssprop`, `@cssstate`, `@attr`, text on every line | conventions §11 |

## 3. `glass-text` (C0-05)

Native element: `<span part="base"><slot></slot></span>`. Text stays in light DOM, so `<h1><glass-text text-style="large-title">` keeps heading semantics and selection, find in page and copy work.

### 3.1 API

| Attribute / property | Type | Default | Notes |
|---|---|---|---|
| `text-style` / `textStyle` | `GlassTextStyleName` (11 styles, reuse type from icon-base) | `body` | sets size, line height, weight, tracking from `--glass-font-<style>-*` |
| `emphasized` | boolean | `false` | uses `--glass-font-<style>-weight-emphasized` |
| `color` | `primary`, `secondary`, `tertiary`, `quaternary` | absent = inherit | maps to `--glass-color-label*`. Absent inherits so text on buttons, tinted fills and clear glass (G24b-t) stays right |
| `line-limit` / `lineLimit` | number | none | 1 = single line ellipsis; n > 1 = `line-clamp` |
| `numeric` | boolean | `false` | tabular figures + numeric change animation (Q1) |
| `monospaced` | boolean | `false` | `--glass-font-mono` |
| `unselectable` | boolean | `false` | S03-s: turns text selection off (`user-select: none` and `-webkit-user-select: none` on the base, inherited by the slotted text and markup). Absent: selectable. Boolean attributes default to false, so the opt-out is the attribute, not a "selectable" one |

`font-family` inherits (`--glass-font-sans` only on `:host` fallback), so the app font (Q14, Q25) applies.

### 3.2 Parts, props, states

- Parts: `base`; with `numeric` also `digit` (one rolling column, aria-hidden).
- CSS props: `--glass-text-color` (overrides `color`).
- States: `more-contrast`, `animating`.

### 3.3 Behaviour

- Increase Contrast: emphasized weight is used, matching the bold text on surfaces (Q7). Colours follow the contrast tokens.
- Selectable by default (S03-s); the `unselectable` attribute turns selection off, for slotted text and markup, in Chromium, Firefox and WebKit.
- Numeric change (registry motion "state (numeric content change)"): only with `numeric`. A `MutationObserver` on the host's light DOM (characterData, childList, subtree) reads old and new text. Strings are aligned at their end (numbers grow at the start). Unchanged characters stay still; changed characters animate per Q1 in a shadow overlay that is `aria-hidden`; the slotted text stays in the tree for assistive tech and is shown again when the animation ends. Direction: up when the new parsed number is larger, down when smaller, using `formatNumber`-safe digit parsing (any `\p{Nd}`). Several changes in one task: only the last one animates from the shown value. A change mid-animation restarts from the currently shown value.
- Motion: `static motion = { state: { token: 'spring.snappy' } }`. Reduced: the roll becomes a cross-fade (Q12). `none`: instant.
- No live region; apps add `aria-live` when the number must be spoken.
- Screen readers: the overlay is `aria-hidden`; the real text is only hidden visually (clip, not `display: none` / `visibility`), so it is read once, as a whole, never digit by digit, also mid-animation.
- Selection and copy: the slotted text is the only selectable text (overlay `user-select: none`); a copy during the roll gives the new value. A live selection over the text skips the animation (instant change) so the highlight never sits on hidden text.
- Frameworks: Vue and React change text in place (one `characterData` mutation on the same text node) or replace the node (childList); both are handled. Rapid changes: each starts from what is on screen; at most one overlay exists.
- Reduce Motion both ways: switching it on mid-roll finishes as a fade; switching off takes effect on the next change.

## 4. B5 `GlassAvatarBase` (`src/bases/avatar-base.ts`)

Abstract, no tag, extends `GlassElement`, `static dependencies = [GlassImage]`. It owns: `src`, `name`, `initials`, `label`, size (Q4), the initials derivation, the image-or-initials switch and the a11y name. Render hook: `protected renderAvatar()` gives the circle; a subclass (C9-04) may wrap it with a caption via `render()`. Styles are exported as `GlassAvatarBase.styles` like `GlassIconBase`.

### 4.1 Initials derivation (`initialsFor(name, locale)`)

1. `initials` attribute set: used as is (trimmed, max 3 graphemes).
2. Trim, split `name` on Unicode white space; drop words without a letter (`\p{L}`), so "(Dr.)", "-", emoji-only tails are skipped.
3. Graphemes via a cached `Intl.Segmenter(locale, { granularity: 'grapheme' })`, added as `getGraphemes(text, locale)` in `src/locale/format.ts` (conventions §13: never `Intl` directly).
4. Two or more words: first grapheme of the first word + first grapheme of the last word ("Ian van Wijma" → "IW").
5. One word: its first grapheme ("Anna" → "A").
6. First word in a script without case (Han, Hiragana, Katakana, Hangul, Thai, Arabic, Hebrew...: no `toLocaleUpperCase` change and no spaces) → one grapheme only ("李小龙" → "李").
7. Upper-case with `toLocaleUpperCase(resolveLocale(this))` ("ilker" in `tr` → "İ").
8. Nothing left (empty name, no letters) → person glyph, drawn by us as inline SVG (no Apple artwork, Q14/Q16).
- Shown text runs in `dir="auto"`; the order of initials is the order of the words.

### 4.2 Image vs initials

- Initials (or glyph) are always rendered underneath; the `glass-image` sits on top and fades in on load (5.4). So: while loading and after an error the initials show, never a blank or a broken image.
- Cached image: shown at once, no initials flash (5.4 rule applies inside).
- `src` removed: back to initials without animation.

### 4.3 a11y

- Host `internals.role = 'img'`, `internals.ariaLabel = label || name`. The inner image gets `alt=""` and the initials are `aria-hidden`, so the name is read once.
- Neither `label` nor `name`: role `none` + dev warning, unless the host has `aria-hidden="true"` (spinner pattern, G24b-r). An avatar next to the visible name should get `aria-hidden="true"`; documented.

## 5. `glass-image` (C0-08)

Native element: `<span part="base"><img part="image"> <span part="fallback" aria-hidden="true">…</span></span>`.

### 5.1 API (mirrors `<img>`, Q18)

| Attribute | Default | Notes |
|---|---|---|
| `src`, `srcset`, `sizes` | none | passed to the inner `<img>` |
| `alt` | none | passed through; `alt=""` decorative; missing `alt` → dev warning |
| `width`, `height` | none | passed through for intrinsic aspect ratio (no layout shift) |
| `loading` | browser default (`eager`) | `lazy` allowed |
| `decoding` | `async` | |
| `fetchpriority` | browser default | passed through |
| `crossorigin`, `referrerpolicy` | browser default | passed through. A change loads the picture again, tracked like a new `src` (S03-u): failure gives `error`, success fires `load` again. `sizes` does the same when there is a `srcset` |
| `fit` | `fill` (browser and UIKit default) | `object-fit`: `fill`, `contain`, `cover`, `none`, `scale-down` |
| `position` | `center` | `object-position` |
| `radius` | `0` | same names as `glass-surface` (G24a-d): use names, `small`/`medium`/`large` (G24a-e), or px number |

Read-only properties: `complete`, `naturalWidth`, `naturalHeight`, `currentSrc` (from the inner `<img>`). No `<picture>` art direction in S03.

### 5.2 Parts, props, states

- Parts: `base`, `image`, `fallback`.
- CSS props: `--glass-image-placeholder` (fill while loading / error, default `--glass-color-fill-tertiary`).
- States: `loading`, `loaded`, `error`.

### 5.3 Layout

Host `display: inline-block`, `overflow: hidden`, `border-radius` from `radius`; `aspect-ratio` follows `width`/`height` when both set; the app sizes the host with CSS.

### 5.4 Load fade

- `static motion = { enter: { token: 'fade' } }`; `MotionController` runs opacity 0 → 1 on the `image` part. Reduced Motion keeps the fade (it is a fade, Q12). `none`: instant.
- Cached image, no flash: after the `src` is written to the inner `<img>` (in `updated`), check `img.complete && img.naturalWidth > 0` synchronously (a cached size 0 image waits for its `load` or `error`). True → state `loaded` at once, opacity 1, no fade. Properties set before first render and several in the same task are applied in one Lit update, so only the final `src` is written.
- Otherwise: state `loading`, image opacity 0, placeholder fill shows. On `load`: `await img.decode()` (ignore its rejection), then fade in.
- `src` change while loaded: the old image stays visible until the new one is decoded, then the new one fades in over it (no blank frame). Done by keeping a second `<img>` only during the swap; the first is removed after the fade.
- Stale events: each load gets a sequence number; a `load`/`error`/`decode` result whose number is not the latest is ignored. Covers `src` changed during load and `src` set twice in one task.

### 5.5 Error safe state

On `error` (a `load` is always good, even with `naturalWidth === 0`, as for an SVG with only a viewBox, S03-u): state `error`, image hidden, `fallback` part shows (S03-b):

- New attribute `fallback`: `text` (default) or `icon`.
- `text` with a non-empty `alt`: grey fill (`--glass-image-placeholder`) + the alt text, centred, `--glass-color-label` (secondary label measured 3.28:1 on the fill, below 4.5), `footnote` text style, wraps; clipped to the box with `overflow: hidden`, `overflow-wrap: anywhere` and a line clamp computed from the box height, so long alt text never spills out.
- `icon`, or `text` with missing or empty `alt`: grey fill + a small "no picture" icon (our own inline SVG, `--glass-color-label-tertiary`, size clamped to the box).
- Announcement once: the inner `<img alt>` stays in the tree and is the only thing read; the visible alt copy in `fallback` is `aria-hidden`. `alt=""` stays decorative: nothing announced.
- States: `error`, plus `fallback-text` or `fallback-icon` (the resolved look).
- A new `src` leaves the error state.

### 5.6 a11y

No host role. The inner `<img alt>` carries the semantics. Forced colours: placeholder `Canvas` with a 1 px `CanvasText` border; fallback icon `CanvasText`.

### 5.7 Events

`load` and `error` of the inner image do not leave the shadow root, so the host dispatches a plain `new Event('load')` / `new Event('error')` (not bubbling, like `<img>`) once per load (a new `src`, or a reload caused by `crossorigin`, `referrerpolicy` or `sizes`, S03-u). Native names, no `glass-` event, nothing in `custom-events.json` (P6).

## 6. `glass-avatar` (C0-13)

`class GlassAvatar extends GlassAvatarBase`, `static tagName = 'glass-avatar'`. Native element: `glass-image` (an `<img>`) over a `<span part="initials">`.

| Attribute | Default | Notes |
|---|---|---|
| `src` (+ `srcset`, `sizes`, `crossorigin`, `referrerpolicy`, `loading`) | none | passed to inner `glass-image`, `fit="cover"` fixed |
| `name` | none | used for initials and as accessible name |
| `initials` | none | overrides the derivation |
| `label` | none | accessible name when it must differ from `name` |
| `size` | `medium` | S03-d: `small` / `medium` / `large` = iOS 30/42/60, macOS 20/28/40 (tokens `--glass-size-avatar-small|medium|large` per platform), or a px number |
| `tint` | `gray` | S03-c: `gray` (Apple grey gradient, same for everyone) or `name` (a system colour picked from the name) |

- Shape: circle only (Apple people images are round; C9-04 is round too).
- Initials look (S03-c): `gray` = white initials on a grey gradient (light and dark stops as tokens). S03-r: light mode is Apple's lighter grey (white initials about 2.3:1, a documented axe exception for the grey avatar); Increase Contrast (media query and setting) uses the darker pair `avatar-gray-contrast-*`; dark mode is unchanged. `name` = a stable hash of the normalised name (NFC, trimmed, lower-cased with the locale) picks one of the system colours `red orange yellow green mint teal cyan blue indigo purple pink brown`; white initials. Contrast: every colour × light, dark, light more-contrast, dark more-contrast must give white text ≥ 4.5:1; a colour that fails uses a darker shade made the G24b-s way (a fixed darker variant per colour token, generated with the colour tokens and checked by a test). No name (or no letter) → grey.
- Font: inherits the app font, weight `--glass-font-headline-weight`, size 40 % of the circle (`calc()` on the size var), `--glass-color-*` only.
- Parts: `base` (circle), `image` (exported from glass-image), `initials`. CSS props: `--glass-avatar-size`, `--glass-avatar-background`, `--glass-avatar-color`. States: `initials`, `image`, `more-contrast` (adds a 1 px `--glass-color-label-tertiary` ring so light avatars keep their edge), platform states.
- Motion: enter = image fade from glass-image; no exit animation (src removal is instant). Registry "enter/exit" met by the fade.
- Forced colours: circle `Canvas`, ring and initials `CanvasText`.

## 7. `glass-kbd` (C0-14)

Native element: `<kbd part="base">`, one inner `<kbd part="key">` per key (HTML nested-kbd pattern), glyphs `aria-hidden` with a visually hidden spoken text (Q8). Shown on macOS and iPadOS per registry, but it renders on every platform (Q6).

### 7.1 API (S03-g)

- Key style (S03-f): new setting `keyStyle` = `auto` (follow `isApplePlatform()`), `apple`, `pc`; on all levels (attribute `key-style`, `<glass-config>`, `configure()`), like other per-component settings. State `apple-keys` when glyphs show.
- Key names (S03-h): built-in English names (`Command`, `Option`, `Control`, `Shift`, `Function`, `Return`/`Enter`, `Escape`, `Tab`, `Delete`, `Forward Delete`, `Space`, `Up Arrow`, `Plus`, and the punctuation keys `Comma`, `Period`, `Slash`, `Backslash`, `Semicolon`, `Quote`, `Left Bracket`, `Right Bracket`, `Minus`, `Equals`, `Backtick`, S03-t), used for the spoken text and for non-Apple words. Global setting `keyNames` (partial map, `configure({ keyNames: { shift: 'Umschalt' } })`) replaces any of them.

| Attribute | Default | Notes |
|---|---|---|
| `keys` | none | `mod+shift+k` style; tokens: `mod`, `cmd`/`meta`, `ctrl`, `alt`/`option`, `shift`, `fn`, named keys (`enter`, `escape`, `tab`, `backspace`, `delete`, `space`, `up`, `down`, `left`, `right`, `home`, `end`, `pageup`, `pagedown`, `f1`–`f19`), punctuation words (`plus`, `comma`, `period`, `slash`, `backslash`, `semicolon`, `quote`, `leftbracket`, `rightbracket`, `minus`, `equals`, `backtick`) or one character |
| default slot | | free text when `keys` is absent |
| `variant` | `plain` | `plain` or `keycap` (look only, P16; per **Q5**) |
| `text-style` | none = inherit font | same names as glass-text, for use outside menus |

### 7.2 Symbols and order

| Key | Apple glyph | Non-Apple text (Q6) |
|---|---|---|
| mod | ⌘ on Apple, else Ctrl | Ctrl |
| ctrl | ⌃ | Ctrl |
| alt / option | ⌥ | Alt |
| shift | ⇧ | Shift |
| cmd / meta | ⌘ | Win (Windows), Super (Linux) |
| fn | fn | Fn |
| enter ↩, escape ⎋, tab ⇥, backspace ⌫, delete ⌦, space "Space", arrows ← ↑ → ↓, home ↖, end ↘, pageup ⇞, pagedown ⇟ | glyph | Enter, Esc, Tab, Backspace, Del, Space, arrows |

- Apple order is fixed: ⌃ ⌥ ⇧ ⌘ then the key, no separator ("⌃⌥⇧⌘K"). Non-Apple order: Ctrl+Alt+Shift+Win+key, `+` separated (Microsoft style).
- Letters show upper case. Apple detection: `isApplePlatform()` from `interaction/key-map.ts` (same as `hasPrimaryModifier`), not the size `platform` setting.
- RTL: the key run is `direction: ltr; unicode-bidi: isolate`, as on Apple's RTL menus.

### 7.3 Look, sizes

- Plain: inherits colour and font from its context (a menu row sets secondary label colour); letter spacing `--glass-font-<style>-tracking`.
- Keycap (`variant="keycap"`, S03-e): per key opaque `--glass-color-background-secondary` background (a see-through fill could not be checked for contrast), `--glass-width-separator` border in `--glass-color-fill`, new token `--glass-radius-keycap` (iOS 6, macOS 4; our own, no kit value), min inline size 1.6em, padding `0 0.35em`.
- Platform sizes: with no `text-style` it inherits, so it matches the menu (macOS 13 body, iOS menu 15 subheadline per kit 10:228, 10:655). With `text-style`, tokens switch per platform.
- Forced colours: `CanvasText`, keycap border `CanvasText`.
- Motion: none (registry).
- a11y: host has no role. Screen readers read the hidden text (S03-h) in the visible order, e.g. "Shift Command K".

## 8. States summary

| Component | States |
|---|---|
| text | `more-contrast`, `animating`, platform |
| image | `loading`, `loaded`, `error`, platform |
| avatar | `initials`, `image`, `more-contrast`, platform |
| kbd | `apple-keys`, `keycap`, `more-contrast`, platform |

## 9. Reduced motion, contrast, transparency

- Reduce Motion: text roll → cross-fade; image fade unchanged. `motion="none"` → instant everywhere.
- Increase Contrast: text emphasized weight; avatar ring; kbd keycap border uses `--glass-color-label-tertiary`.
- Reduce Transparency: no glass in these four; nothing to do.

## 10. Stories (`stories/template.ts`: `Default`, `States`, `Sizes` required)

- text: Default; States (colours, emphasized, line-limit, numeric with a button that counts, RTL, motion none); Sizes (all 11 styles, iOS and macOS columns); AccessibilityIncreaseContrast.
- image: Default; States (loading with a slow source, loaded, error, cached, fits, radius names, RTL); Sizes (radius names per platform); AccessibilityIncreaseContrast.
- avatar: Default; States (image, initials, one word, CJK, emoji name, no name, failing src); Sizes (per Q4, both platforms).
- kbd: Default; States (plain, keycap, Apple vs non-Apple forced, slot text, RTL); Sizes (text styles, both platforms).
- Visual baselines come from every story automatically (conventions §17).

## 11. Tests (`tests/components/*.test.ts`, bun:test + Playwright, all 3 browsers)

text: T1 each style sets the token size per platform; T2 textSizing fixed vs scalable and textScale change computed size; T3 `color` absent inherits; T4 Increase Contrast weight; T5 numeric: changed digits animate, unchanged do not, accessible text equals the new value during animation; T6 two changes in one task animate once; T7 motion none no animation; T8 line-limit ellipsis; T9 axe clean.

image: I1 load fades in (animation count 1); I2 cached image (load twice, second instance) has no fade and is `loaded` in the first frame; I3 error state + fallback + alt still in the a11y tree; I4 src change during load: only the latest load/error counts (delay route via Playwright `page.route`); I5 src set twice in one task: one request result honoured; I6 `src` set as a property before `define()` and before connect; I7 src swap keeps the old image until the new one decodes (no frame with neither); I8 host gets `load`/`error` once; I9 missing alt warns, `alt=""` does not; I10 radius names per platform; I11 forced colours placeholder visible; I12 axe.

avatar: A1 initials table (two words, three words, one word, CJK, Hangul, Turkish locale, emoji, combining marks, punctuation words, empty); A2 initials while loading and on error, image after load; A3 cached image: initials never painted; A4 role img + name, inner alt empty; A5 no name warns unless aria-hidden; A6 sizes per Q4; A7 `define(GlassAvatar)` registers `glass-image` (G26-e); A8 axe.

kbd: K1 `mod+shift+k` on Apple → "⇧⌘K", forced non-Apple → per Q6; K2 Apple modifier order whatever the input order; K3 named keys map; K4 spoken text per Q8; K5 RTL keeps key order; K6 slot fallback; K7 axe.

Unit (no browser): `initialsFor`, key parser, `getGraphemes`.

## 12. Files touched

| File | Change |
|---|---|
| `packages/core/src/components/text/text.ts`, `.styles.ts`, `.stories.ts` | new |
| `packages/core/src/components/image/image.ts`, `.styles.ts`, `.stories.ts` | new |
| `packages/core/src/components/avatar/avatar.ts`, `.styles.ts`, `.stories.ts` | new |
| `packages/core/src/components/kbd/kbd.ts`, `.styles.ts`, `.stories.ts` | new |
| `packages/core/src/bases/avatar-base.ts` | new (B5) |
| `packages/core/src/bases/icon-base.ts` | move `GlassTextStyleName` to a shared spot (`tokens/metrics.ts`) and re-export, so text and kbd reuse it |
| `packages/core/src/locale/format.ts` | add cached `getGraphemes` |
| `packages/core/src/interaction/key-map.ts` | add key-name parser and symbol map (or `src/locale/keys.ts`) |
| `packages/core/src/tokens/metrics.ts` (+ generated) | avatar sizes (Q4); keycap radius if Q5 keeps keycaps |
| `packages/core/src/index.ts` | export the four classes and `GlassAvatarBase` |
| `tests/components/{text,image,avatar,kbd}.test.ts` + `-fixture.ts` | new |
| `tests/visual/**` | new baselines (Docker update) |
| `docs/decisions.md` | owner answers to Q1–Q8 |
| `docs/plan/tracker/index.html` | S03 status |
| React / Vue wrappers | generated from the manifest, nothing committed |

## 13. Definition of done

All 15 items of registry A4 per component. "n/a": form association (none are form-associated), custom events (none).

## 14. Out of scope

Menu items using `glass-kbd` (S10), monogram lockup (C9-04), `<picture>` art direction, avatar groups, status badges on avatars, image well (macOS).

## 15. Risks

- `Intl.Segmenter` is in all floor browsers (Q21); no fallback needed.
- A `load` that fires before the listener is attached is covered by the synchronous `complete` check after writing `src`.
- `img.decode()` rejects for some SVG sources; rejection is ignored and the fade still runs.

## 16. Settled by the lead's defaults

User-visible ones are recorded as S03-i to S03-s in `docs/decisions.md`. Text selection is decided (S03-s: selectable, `unselectable` turns it off) and so is the light-mode avatar grey (S03-r: Apple's lighter grey, a documented axe exception; Increase Contrast uses the darker grey).

- `glass-text` renders a `<span>`; headings come from the app's own `<h1>`–`<h6>` around it.
- `glass-text` colour attribute is `color` with `primary`/`secondary`/`tertiary`/`quaternary`, absent = inherit.
- `glass-text` is selectable; `unselectable` turns it off (S03-s).
- Increase Contrast makes `glass-text` use the emphasized weight (matches Q7 surfaces).
- Numeric animation is opt-in with `numeric`; `numeric` also turns on tabular figures.
- `glass-image` `fit` default `fill`, `loading` default `eager` (browser defaults); `radius` reuses G24a-d names.
- Image `src` swap keeps the old image until the new one is ready.
- `glass-image` re-dispatches native `load`/`error` on the host.
- Avatar is always a circle; initials are the first and last word's first grapheme, one for one word or uncased scripts; empty name shows a person glyph drawn by us.
- Avatar a11y: role img named by `label` or `name`; warn when nameless and not `aria-hidden`.
- kbd glyph style follows the real device (`isApplePlatform`), not the size `platform` setting; Apple order ⌃⌥⇧⌘.
- kbd key run stays left to right in RTL.

## 17. Owner answers (were open questions)

| # | Question | Answer | Decision |
|---|---|---|---|
| Q1 | How should a changing number animate? | Roll digits | S03-a |
| Q2 | What does an image show when it fails to load? | Per element `fallback`: `text` (default, grey fill + alt text) or `icon`; no alt text → icon; `alt=""` decorative; alt read once | S03-b |
| Q3 | What do avatar initials look like? | Grey gradient default; `tint="name"` colour per person, white text ≥ 4.5:1, no name → grey | S03-c |
| Q4 | How is the avatar size set? | `small`/`medium`/`large` (iOS 30/42/60, macOS 20/28/40) or px | S03-d |
| Q5 | What does a shortcut look like? | Plain glyphs; `variant="keycap"` option | S03-e |
| Q6 | Shortcuts on non-Apple devices? | Follow the device; `keyStyle` setting forces one | S03-f |
| Q7 | How are keys given? | `keys="mod+shift+k"`, slot for free text | S03-g |
| Q8 | Key names? | Built-in English, replaceable with `keyNames` | S03-h |
