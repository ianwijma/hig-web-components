# S24 spec: Value 2: segmented control and rating

Task: [S24](../tasks/S24-segmented-control-and-rating.md). Definition of done: `docs/definition-of-done.md` (all 15 items).
Read: docs/conventions.md sections 8, 9, 10, 11, 14, 16, 17, 18, 19, 27 (toggle inputs, radio, radio group), 33 (tab bar: drag lens) and 35 (the result); decisions S24-a to S24-e in docs/decisions.md.
Patterns: `glass-radio` / `glass-radio-group` (S07), `glass-switch` (thumb drag and glass lens, G24b-l), `glass-tab-bar` and `glass-tab-bar-item` (child item tag, drag lens), S25 (files, tests, stories, registry, a11y lists).

## 1. Decisions that apply

| ID | Rule |
|---|---|
| S24-a | Segments are child `glass-segment` elements holding text or an icon; scope bar (S38) and tab view (S35) reuse the tag. |
| S24-b | Empty star = outline star (Tabler `star`); filled = `star-filled`. All `max` positions always show. |
| S24-c | Each star is named by its number in the page language (`Intl.NumberFormat` with the resolved locale, see `src/locale`). No built-in English text; the app names the group (`aria-label` / `label`, via the label controller). |
| S24-d | A rating can be cleared to 0: click the current star, or Left/Down from 1. Attribute `clear="auto \| never"` (default `auto`; same style as `clear-button` of S08-a) turns that off; with `never` the minimum the user can reach is 1. |
| S24-e | Rating arrows stop at 0 (or 1 with `clear="never"`) and at `max`, no wrap; Home / End go to those ends. |
| Q18, Q19, P6, P11, P16 | Wrap native radios; works in a plain form; native `input` / `change` only; drag has keyboard alternative; `readonly` is an attribute. |

Where Apple gives no clear answer the value is provisional and marked so (rule P19); where Apple is clear it is the default, configurable where reasonable.

## 2. Architecture (both components)

Both hosts are `FormAssociatedMixin(GlassElement)` elements that render ALL their native `<input type="radio">` in their OWN shadow root, with one shared inner name, so the browser groups them natively (Tab stop on the checked radio, Space checks, native `required`). The mixin's `nativeControl` returns the checked radio, else the first enabled one (for validity); override `formValue()` (checked radio's value or `null`), `formState()`, `formStateRestoreCallback()`, `readNativeControl()`; call `syncFormState()` after code changes. `value` attribute = default, `value` property = current, reset back to default (conventions section 9). `name`, `disabled`, `required`.

### 2.1 Segmented base `packages/core/src/bases/segmented-base.ts` (B5, `GlassSegmentedBase`)

- Segments: the host's light-DOM `glass-segment` children (MutationObserver on child list and on `value`, `disabled`, `label`, `hidden` of the children). The shadow root uses manual slot assignment (`slotAssignment: 'manual'`): per segment it renders `<label part="segment"><input type="radio" ...><slot></slot></label>` and assigns that slot to the segment with `slot.assign(segment)`. Hidden segments get no radio. Segment value = its `value` attribute, else its index as a string (like the tab bar).
- Equal-width segments (HIG); `role="radiogroup"` on the shadow box of the radios (part `base`), named from the host's `aria-label` / `aria-labelledby` / `label` through `GlassLabelController`. A segment with `label` attribute (icon-only) names its radio with `aria-label`; otherwise the slotted text names it (label wrapping).
- None selected is allowed (native radios, UISegmentedControl `noSegment`): no thumb then.
- Keys: native radio behaviour only (S07-n: all four arrows move and select, wrap, RTL handled by the browser; Home/End nothing). No key handler; RTL Left selects next.
- Thumb: one element (part `thumb`) positioned over the selected segment by a motion channel (logical inline position, like `--glass-switch-progress`); a user change or a value change slides it with the `state` key. Equal widths, so only position. Reduce Motion / `motion="none"`: jump.
- Look at rest: solid thumb (iOS white with shadow x0 y2 blur20 #000/0.06; dark: a token). While pressed or dragged the thumb becomes a growing glass lens (`glass-surface`, default level, `surface.under` = the track, exactly like the switch, G24b-l and conventions 27 "Glass over live DOM"). `GlassSurface` in `static dependencies` (and `GlassSegment`). No new glass levels.
- Drag (P11): `DragTracker` axis x on the track; the thumb follows the finger 1:1 (flipped with `resolveDirection` in RTL); release settles on the nearest enabled segment (or a fling target), then fires `input` then `change` once if the value changed (set the radio `checked` from code; never `.click()`). `gestures="off"` turns drag off. A drag swallows the click after it.
- Track and segments from the kit (docs/hig/10-figma-metrics.md 1.5 and 2.5): iOS height 32 (`control-size` large 50), track capsule, fill #767680/0.12, pad 2, label 13.333 / 590 selected, 510 unselected. macOS height 24, radius 6, track #000/0.08, separators 1x14 #000/0.25 between unselected neighbours (hidden next to the thumb). Dark values from the kit if present, else provisional tokens. Use `min-block-size`, never fixed `block-size` (text scaling). Coarse pointer: each segment's hit area is at least 44 high, centred, without growing the control (negative margin trick as in the S25 clear button).
- States: hover (pointer only), pressed, focus-visible ring on the segment, disabled segment and disabled control (dim token), `:state(more-contrast)` border, forced colours (selected `Highlight` / `HighlightText`, disabled `GrayText`, focus visible; selected, disabled and focused look different), Reduce Transparency (lens frostier, from the surface).
- Motion map declared (`press`, `state`, `drag`, `morph`) per conventions 14.

### 2.2 `glass-segment` (`packages/core/src/components/segment/segment.ts`)

- Thin element: attributes `value`, `disabled` (boolean), `label` (accessible name for an icon-only segment). Renders `<slot></slot>`; holds text or a `glass-tabler-icon`. Not focusable, not form-associated. JSDoc says it only works inside a segmented control (and later scope bar / tab view). Exported, in the manifest, React / Vue wrappers generate. No stories of its own (as `glass-tab-bar-item`); its look is in the control's stories. No `:not(:defined)` rule (the tab bar item has none).

### 2.3 `glass-segmented-control` (`packages/core/src/components/segmented-control/segmented-control.ts`)

- `GlassSegmentedControl extends GlassSegmentedBase`, `static tagName = 'glass-segmented-control'`. Registry row C2-03. JSDoc: APG Radio group, 2 to 7 segments (HIG; no dev warning).

### 2.4 `glass-rating` (`packages/core/src/components/rating/rating.ts`)

- Attributes: `max` (default 5, whole number >= 1), `value` (default "0"; whole numbers 0..max, clamped), `readonly` (P16), `clear` (S24-d), `name`, `disabled`, `required`.
- Shadow: `<div part="base" role="radiogroup">` named by the host label, `aria-readonly` when readonly; one `<label part="star">` per position holding `<input type="radio" value="n" aria-label="<Intl number>">` (visually hidden, kept accessible) and the star icons (filled when n <= value or hover preview, outline otherwise). Accent colour for filled; outline in secondary label colour. Mirror order in RTL by layout only (logical).
- Value 0 = no radio checked; form value `null`; `required` and 0 = `valueMissing`. Otherwise the form value is the number string.
- Keys (S24-e): own keydown on the radios that prevents the native wrap: Right/Up +1, Left/Down -1 (Left/Right swapped in RTL), clamp at min (0, or 1 with `clear="never"`) and `max`; Home = min, End = max. Going to 0 unchecks all and keeps focus on star 1. Tab stop: checked star, else the first (native). Only a click clears (S24-d); Space on the current star does nothing.
- Pointer: click a star sets it; click the current star clears to 0 (if `clear="auto"`). Hover (mouse or pen only) previews the filled stars up to the hovered one; leaving restores. Drag across stars is not required.
- Each user change fires `input` (composed) then `change` on the host once.
- `readonly`: no change by keys or pointer, no hover preview, still focusable and in the tab order, still submits its value; follows the mixin "known gap" note.
- `disabled`: radios disabled, dimmed.
- Sizes: star size and gap as tokens in `tokens/metrics.ts`; Apple gives no numbers: provisional. Coarse pointer: each star's hit area is at least 44 x 44, centred, without overlapping neighbours (the gap may grow).
- States: focus-visible ring per star, hover preview, more-contrast, forced colours (filled, empty, focused and disabled differ), Reduce Motion (no fill animation).
- Motion map: `press`, `state` (fill fade).

## 3. Shared integration

- Export in `packages/core/src/index.ts`; tests `tests/components/<name>.test.ts` (+ fixture) and `tests/bases/segmented-base.test.ts`; `tests/a11y/a11y.test.ts` and `tests/visual/support/axe.ts` lists if they enumerate tags; `packages/react/type-tests/types.tsx`; `tests/wrappers/react-ssr.test.ts`; stories `Default`, `States`, `Sizes` (plus `RTL`, `Readonly` for rating, `IncreaseContrast` / `ReduceTransparency` where the pattern has them).
- Tests must be able to fail (assert real values). Each done-when item gets a test:
  - Segmented: arrow keys move selection (LTR and RTL); thumb drag settles on the nearest segment and fires input then change once; tap fires once; disabled segment skipped; form submit, reset, restore; `required` validity; `setCustomValidity` shows the invalid look; value set before define and before first render kept; segments added, removed or hidden update radios and the Tab stop; removing `label` / `value` attributes does not throw; listeners and observers removed on disconnect.
  - Rating: keys clamp, Home/End, RTL, clear by click and Left/Down, `clear="never"`, readonly blocks keys and clicks, hover preview, star names via Intl (`lang="ar"` gives Arabic digits), submit/reset/restore, required, value clamped to `max`, `max` change, null attributes.

## 4. Work plan

1. Groundwork: tokens for both components in `tokens/metrics.ts` / `tokens/colors.ts`, then `bun run tokens` (never hand-edit `*.generated.ts`); `bases/segmented-base.ts`; `components/segment/`; exports.
2. `glass-segmented-control` (after 1).
3. `glass-rating` (after 1, parallel with 2).
4. Final: conventions section 35, registry rows C2-03 / C2-17 / B5, tracker `"status":"done"`, visual baselines (`test:visual:update`, docker) for the new stories and the regenerated size and spacing token stories, full CI-equivalent run (`tokens:check`, `lint:conventions`, `manifest:check`, `typecheck`, `test:unit`, `test:browser`, `build`, `test:visual:docker`).

## 5. Self-check before each commit

Forced-colours states that look identical; 44pt hit areas not centred; crash on null attributes (`label.trim()`); fixed block sizes; value set before define or first render lost; `setCustomValidity` not showing invalid; roving tabindex on a hidden, removed or disabled item; RTL arrows; leftover listeners, observers or frame loops; text visible before upgrade on SSR; axe exceptions too wide (add none); tests that cannot fail.
