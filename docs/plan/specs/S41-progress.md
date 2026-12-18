# S41 spec: Progress

Task: [S41](../tasks/S41-progress.md). Registry rows C6-01, C6-02, C6-03, C6-08, base B5 (Progress base). Owner answers Q1 to Q9 are decisions S41-a to S41-i (section 8). Further choices follow rule P19 and get rows S41-j onward (section 9).

## 1. Goal

Four tier 6 components: `glass-progress-bar`, `glass-progress-circle` (both on the new `GlassProgressBase`), `glass-refresh-control` (pull to refresh) and `glass-skeleton` (extra, P8). No glass, no form association (no value control). Only native events, plus `glass-refresh` (justified, section 6).

## 2. Shared rules

Same as [S07 spec section 2](S07-toggles.md#2-shared-rules): files `packages/core/src/components/<name>/<name>.ts|.styles.ts|.stories.ts`, tests `tests/components/<name>.test.ts` + `<name>-fixture.ts`, `static tagName`, no register on import, tokens only (`metrics.ts` `SIZES` + `bun run tokens`), light/dark via `light-dark()`, `:state(more-contrast)`, forced colours (conventions section 16), logical properties, full JSDoc (CEM), pre-upgrade properties win, attributes removed or set to `null` never crash an update. Wrapper registration of inner elements follows G25-g.

Known review findings to check on every component: forced-colours states must look different from each other; any hit area centred on its visual; attribute removal / `null`; text scale (`--glass-text-scale`, follow `glass-spinner` for what scales); no listener, timer, animation or promise callback left behind when the element is removed mid-drag, mid-animation or while a `waitUntil` promise is pending.

## 3. Progress base (B5) — `packages/core/src/bases/progress-base.ts`

- `GlassProgressBase` wraps a native `<progress part="progress">` (Q18), which gives `progressbar` semantics.
- `value` (number, attribute `value`) and `max` (default 1, as native). No `value` (absent, `null`, NaN) = indeterminate, as native: the inner `<progress>` has no `value` attribute, so no `aria-valuenow`. Value clamped to 0..max. `:state(indeterminate)`.
- Name: `label` attribute sets `aria-label` of the inner progress; host `aria-label`, `aria-labelledby` and an outer `<label>` win (reuse `packages/core/src/a11y/label.ts`). No name at all: developer warning (as spinner, G24b-r) but still exposed.
- Optional `value-text` attribute -> `aria-valuetext`.
- Sets a motion channel `--glass-progress` (0..1) on `.base`, declared `movement` in the motion map, so value changes animate with `state` and jump under Reduce Motion / `motion="none"`.
- Exposes `platform`, `control-size`, `accent`, `motion` like siblings.

## 4. `glass-progress-bar` (C6-01)

- Capsule track + accent fill from inline-start (RTL: from the right, via logical props).
- Thickness (P19, Apple kit): iOS 4 px; macOS `control-size` small 6 / medium 10 (default medium). iOS has one size; `control-size` is ignored there (document). Track `#787878` at 20 % (kit), fill = accent. Increase Contrast: stronger track. Forced colours: track border `CanvasText`, fill `Highlight`.
- Indeterminate (S41-a, S41-b): an accent segment slides across the track in a loop (inline direction, RTL mirrored), same on iOS and macOS. Motion `loop`. Reduce Motion (Q12): segment stands still, centred and 40 % wide (S41-x, as in forced colours S41-t), and pulses opacity. `motion="none"` and `motion-loop="none"`: stands still the same way.
- Width: fills its inline size (block element, `min-inline-size` token).

## 5. `glass-progress-circle` (C6-02)

- Visually hidden native `<progress>` (from the base) + `aria-hidden` SVG.
- Determinate (S41-c): ring, gray track, accent arc with round ends, starts at 12 o'clock, clockwise; not mirrored in RTL (S41-j).
- Sizes (P19): the spinner sizes, `control-size` small / medium / large: iOS 14 / 20 / 35, macOS 16 / 24 / 32 (reuse or alias the spinner tokens). Stroke width: own provisional token (about size / 8, min 2 px), row S41-k.
- Indeterminate: the spokes spinner look (Apple's indeterminate circular indicator is the spinner), drawn by an inner `glass-spinner` (`aria-hidden`), no copied drawing code. Row S41-l.
- Forced colours: track `GrayText`, arc `Highlight`.

## 6. `glass-refresh-control` (C6-03)

- Wrapper (S41-f): `<glass-refresh-control><glass-scroll-view>…</glass-scroll-view></glass-refresh-control>`. The scroll view does not change. Shadow: `.indicator` (an inner `glass-spinner`, `aria-hidden`) above `.content` (default slot), which is translated down by the pull. The scroller is the first slotted `glass-scroll-view` (its scrolling element) or, failing that, the first slotted element.
- Pull: a `DragTracker` (gestures/drag-tracker.ts) on the host, axis y. Starts only when the scroller is at the top (`scrollTop <= 0`) and the move is downward. Follows the finger 1:1 (task). Every pointer type pulls (S41-i). While pulling, the spinner ticks fill one by one with the pull (UIRefreshControl, row S41-m); this needs an internal ticks channel on `glass-spinner` (groundwork, not a public attribute unless the spinner already has a pattern for it).
- Threshold: own provisional token `refresh-threshold` 64 px (row S41-n). Release past it: `refreshing = true`, content rests at the indicator height, spinner spins (`loop`), and `glass-refresh` fires. Release below it: springs back (`drag`; under Reduce Motion and `motion="none"` it jumps, no animation).
- Touch: the browser must not steal a downward pull at the top, and normal scrolling must keep working: at the top the scroller gets `touch-action: pan-x pan-down` (else `pan-x pan-y`; the pull-to-refresh example of the Pointer Events spec), updated on `scroll`; check `gestures/scroll-handoff.ts` / `scroll-hooks.ts` (used by the sheet, S11-f) and reuse them instead of new code. `overscroll-behavior-y: contain` on the scroller while attached.
- Mouse (S41-i, guard rows S41-o): a mouse pull starts only at the top, past the normal slop, mostly vertical, not from an editable field (`input`, `textarea`, `select`, `[contenteditable]`) and not when the user already has a non-collapsed text selection. Once a mouse pull starts it prevents the default (no selection while pulling). A mouse drag that does not qualify is left to the browser (text selection still works everywhere below the top or sideways).
- End (S41-h): the app sets `refreshing = false` (property, reflects attribute `refreshing`), or calls `event.waitUntil(promise)`; when every passed promise settles (fulfilled or rejected), `refreshing` turns false. A promise settling after the element was removed, or after `refreshing` was already cleared, does nothing. Setting `refreshing = true` from code shows the spinner without firing the event (UIKit `beginRefreshing`).
- `glass-refresh` (P17): class `GlassRefreshEvent extends CustomEvent<null>` with `waitUntil(promise)`; bubbles, composed, not cancelable. CEM reason: no native event says "the user asked for fresh data" (`scroll`, `scrollend`, `pull` do not exist / do not mean that). Add to `packages/core/custom-events.json` and conventions line 120 (planned -> built).
- `disabled` attribute and G3 `gestures="off"` turn the pull off; `refreshing` from code still shows.
- Keyboard (S41-g): the library ships no refresh button or shortcut. JSDoc, story and conventions section say the app must offer its own (for example a toolbar button that sets `refreshing` and loads). The control itself is not focusable; the scroll view keeps its own keyboard scrolling.
- Accessibility: the indicator is `aria-hidden`; the host sets `aria-busy="true"` while refreshing (row S41-p). No developer warning for a missing label.
- Motion map: `drag` (spring back / to rest), `loop` (spinner), `enter`/`exit` (indicator fade). Reduce Motion: spring back jumps, drag still follows the finger (Q12).
- Cleanup: disconnect releases the tracker, pointer capture, scroll listener, restores the scroller's `touch-action` / `overscroll-behavior`, cancels animations; pending promises of a control that stays removed become no-ops (a control that is only moved in the DOM still ends its refresh). While refreshing the host reserves the indicator height at its bottom, so all content stays reachable.

## 7. `glass-skeleton` (C6-08, extra)

One tag, both uses (S41-d):

- Attributes: `loading` (boolean), `shape` = `text` (default) | `rect` | `circle`, `lines` (text lines, default 1 standalone / 3 as default wrapper placeholder).
- Placeholder is shown when `loading` is set OR the default slot has no assigned content (a standalone shape). Otherwise the content shows.
- Shadow: `<div part="base" aria-busy=…>` containing `.placeholder` (`slot="placeholder"` if the app gives one, else bars built from `shape` + `lines`, `aria-hidden`) and the default slot (hidden and `inert` while loading). `aria-busy="true"` on the base while the placeholder shows, removed otherwise.
- Wrapper: when `loading` is removed the content fades in (`enter`).
- Shapes: `text` = rounded bars at the text line height (scales with `--glass-text-scale`), last line shorter (row S41-q); `rect` = rounded rectangle filling the host size; `circle` = circle at the host size (default size token). Colour: Apple fill colour (secondary system fill, light 16 % / dark 32 %; first the quaternary fill, 8 % / 18 %, was almost invisible on white) (rows S41-r, S41-v); Increase Contrast uses the base system fill (20 % / 36 %).
- Pulse (S41-e): soft opacity pulse, `loop`; keeps running under Reduce Motion (only opacity, like G24b-p); `motion="none"` stands still.
- Forced colours: shapes get a `CanvasText` outline so they stay visible.

## 8. Decisions (answers to Q1 to Q9)

| Q | Decision | Row |
|---|---|---|
| Q1 | Indeterminate bar: accent segment sliding in a loop | S41-a |
| Q2 | Same indeterminate bar on iOS and macOS | S41-b |
| Q3 | Determinate circle: ring with round ends | S41-c |
| Q4 | Skeleton: wrapper with `loading` and standalone shapes | S41-d |
| Q5 | Skeleton: soft opacity pulse, also under Reduce Motion | S41-e |
| Q6 | Refresh control wraps `glass-scroll-view` | S41-f |
| Q7 | Keyboard alternative is the app's job; none shipped | S41-g |
| Q8 | Refresh ends by clearing `refreshing` or by `event.waitUntil` | S41-h |
| Q9 | Every pointer pulls, mouse too | S41-i |

## 9. Further rows (P19 / own choices, appended to decisions.md)

S41-j ring not mirrored in RTL; S41-k ring stroke width (own, provisional); S41-l indeterminate circle = spinner look; S41-m ticks fill while pulling; S41-n threshold 64 px (own, provisional); S41-o mouse pull guards; S41-p `aria-busy` on the refresh control while refreshing; S41-q text skeleton last line shorter; S41-r skeleton colour = Apple fill colour; plus the bar sizes and colours (P19, Apple kit). Wording: "By rule P19: …" or "Our own choice, provisional: …", "written into" = the real file.

## 10. Work plan

1. Docs (own commit): this spec, decisions.md S41-a..i, open-questions.md, tracker S41 `"status":"done"`.
2. Groundwork (own commit, outside the S41 components): `GlassProgressBase`, tokens (`SIZES` + colours, `bun run tokens`), spinner ticks channel. Existing spinner tests must pass.
3. Components: bar + circle; skeleton; refresh control (one commit each).
4. Final (own commit): `src/index.ts` exports, `custom-events.json`, CEM + React/Vue wrappers regenerate, `packages/react/type-tests/types.tsx`, `tests/wrappers/react-ssr.test.ts`, `tests/a11y/a11y.test.ts`, `tests/visual/support/axe.ts`, conventions section 36 "Progress (S41)" + line 120, decisions rows S41-j onward, visual baselines (`test:visual:update`, docker).

## 11. Verify

- Per component: `bun test tests/components/<name>.test.ts` only.
- Tests per done-when: bar and circle determinate (`aria-valuenow`, max) and indeterminate (no `aria-valuenow`), name sources; refresh 1:1 follow (pointer moves of n px move content n px), threshold, `glass-refresh` + `waitUntil` resolve and reject, clearing `refreshing`, removal mid-pull and mid-promise, mouse guard (editable field, sideways drag), `gestures="off"`, `disabled`; skeleton `aria-busy` on/off for wrapper and standalone, Reduce Motion keeps the pulse, `motion="none"` stops it; attribute removal / `null` on every attribute.
- Final full run once: `test:unit`, `typecheck`, `lint:conventions`, `manifest:check`, `tokens:check`, `build` (CEM and wrappers regenerate with no diff), `test:browser`, visual (`test:visual:docker`), output to scratchpad.
