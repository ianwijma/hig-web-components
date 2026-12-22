# S15 spec: Grids: collection and carousel

Task: [S15](../tasks/S15-grids.md). Registry rows C3-05 (`glass-collection`) and C3-15 (`glass-carousel`, extra, P18). Status: **phase 1, provisional**. Everything marked **(OC-n)** rests on the recommended option of an open choice (section 11) and changes if the owner picks another. Further own choices get rows S15-a onward when they are written into `docs/decisions.md` (wording as S41: "By rule P19: …" or "Our own choice, provisional: …").

## 1. Goal

- `glass-collection` + child `glass-collection-item`: an ordered grid (or one row) of items, optional selection (form-associated), reorder by pointer and keyboard, items morph into place.
- `glass-carousel`: a horizontal shelf of any elements with scroll snap, usable without a pointer.
- No glass on either host (registry: Glass no). Native events, plus one custom event `glass-reorder` (section 5).

## 2. Decisions that apply

| Row | What it means here |
|---|---|
| P6, P17 | Native `change`/`input` for selection, `scroll`/`scrollend` for the carousel; `glass-reorder` only after the re-check (section 5). |
| P11 | Pointer reorder on by default with a keyboard alternative; follows the `gestures` setting. |
| P14, P16 | Item has its own structure and state, so its own tag `glass-collection-item`. `layout` (grid, row) only changes the look: an attribute. Carousel slides are any elements, no child tag. |
| P18 | Carousel is a kept extra. |
| P19 | Apple by default; open choices only where section 11 says so. |
| Q12 | Reduce Motion: moves become fades, no bounce, a drag still follows the finger. |
| Q13 | Browser scrolling by default (through `glass-scroll-view`). |
| Q18 | No native element for either: custom, reason in the class JSDoc (a CSS grid of slotted items; a scroll-snap container). |
| Q19 | Collection with `selection` is a value control: form-associated, reset, restore, validity. |
| Q29 | No copied code. |
| G16b-a, S09-l, S32-d | Words: see OC-8. |
| S01-b | FLIP rules of the effect group (no slide on first layout, scroll, resize, setting change, or when the app animates). Reused for the morph. |
| S13-g, S13-j, S13-m | Long lists: `content-visibility: auto` on items; the grid does not scroll itself; a click on a control in an item does not select it. |
| S04-d/e/g | Scroll view edge effect, edges and scrollbar used by the carousel and the row layout. |

## 3. Groundwork (outside the components)

1. **`packages/core/src/interaction/grid-focus.ts`** — `GridFocusController` (ReactiveController). Roving tabindex over items laid out in 2D. Columns are measured from layout (items whose block start matches the first item's), re-measured on resize. Keys: Left/Right (flipped in RTL via `key-map.ts`), Up/Down by column, Home/End = row start/end, Ctrl+Home/End = first/last, PageUp/PageDown = visible rows (fallback `PAGE_FALLBACK`). No wrap (APG grid). Skips disabled items for focus but keeps them in the count. May use `pickSpatial` from `spatial-focus.ts` for ragged last rows. Exposes `rows(): HTMLElement[][]` for the ARIA rows (OC-1).
2. **`packages/core/src/motion/flip.ts`** — extract the measure / invert / play part of the effect group slide (S01-b) into a shared helper: `measure(items)`, `play(items, before, motionEntry)`. The effect group then uses it; its tests must stay green. Reduce Motion: a crossfade (opacity out at old place, in at new) instead of a slide.
3. Tokens in `metrics.ts` + `bun run tokens`: collection item min size, gap (iOS, macOS), carousel item inline size, gap, inset; lift scale and shadow. Values Apple does not give are marked `S15 PROVISIONAL`.
4. `locale/strings.ts`: English defaults (OC-8): `DEFAULT_PREVIOUS_LABEL` "Previous", `DEFAULT_NEXT_LABEL` "Next", reorder messages.

## 4. `glass-collection` (C3-05)

### 4.1 Public API

| Kind | Name | Notes |
|---|---|---|
| attr | `layout` | `grid` (default, `repeat(auto-fill, minmax(var(--glass-collection-item-min-size), 1fr))`) or `row` (one line, scrolls inline in an inner `glass-scroll-view part="scroller"`, edge effect `none`). |
| attr | `selection` | `none` (default), `single`, `multiple`. As `glass-list`. |
| attr | `reorderable` | boolean. Pointer + keyboard reorder. |
| attr / prop | `name`, `value`, `required`, `disabled` | As `glass-list` (FormAssociatedMixin). `value` = first selected value; `values` (prop) = all. Form value: OC-5. |
| attr | `label` | Accessible name (host `aria-label` / `aria-labelledby` win, `a11y/label.ts`). Dev warning when no name. |
| attr | `move-label`, … | Reorder announcement templates, English defaults (OC-8). |
| attr | `platform`, `motion`, `motion-*`, `gestures`, `long-press-duration`, `long-press-movement` | Standard G3 settings, four steps. |
| methods | `selectAll()`, `clearSelection()`, `moveItem(item, toIndex)`, `removeItem(item)` | `moveItem` = programmatic reorder with morph, no event. `removeItem` plays `exit` then removes (own choice: a plain DOM remove has no exit, the others just morph into the gap). |
| slot | default | `glass-collection-item` only; other children get a dev warning and are hidden from the grid role. |
| parts | `grid`, `row` (each ARIA row box), `scroller` (row layout), `drop-indicator` | |
| CSS | `--glass-collection-item-min-size`, `--glass-collection-gap`, `--glass-collection-columns` (fixed count, overrides auto-fill) | |
| states | `:state(reordering)`, `:state(dragging)` | |

`glass-collection-item`: attrs `value` (falls back to text content), `selected`, `disabled`; default slot = content (image, card, anything). Parts `base`, `selection` (indicator, OC-6). States `:state(selected)`, `:state(lifted)`, `:state(focus-visible)`. Uses `content-visibility: auto` + `contain-intrinsic-size: auto <min size>` (S13-g).

### 4.2 ARIA and keyboard (APG grid, provisional on OC-1)

- Host role `grid` (ElementInternals), `aria-multiselectable` when `multiple`, `aria-rowcount`/`aria-colcount`. Shadow uses `slotAssignment: 'manual'`: one `<div role="row" part="row" style="display: contents">` with its own slot per visual row; `GridFocusController.rows()` assigns items to rows on layout change (OC-1). Item role `gridcell`, `aria-selected` when selectable, `aria-disabled`, `aria-rowindex`/`aria-colindex`.
- One Tab stop (the last focused or first selected item). Keys per section 3.1. Space toggles / selects; Shift+arrows extend, Ctrl/Cmd+A selects all (`multiple`); Enter activates (native `click` on the item). Items with controls inside: Enter or F2 moves focus into the item's first control, Escape returns (APG grid "cell with widgets"); our own choice, provisional. S13-m: a pointer press on an inner control does not select.
- RTL: Left/Right flipped, layout via logical properties; tested.

### 4.3 Selection and form (Q19)

Reuse `SelectionModel` (`navigation/selection.ts`) and the form parts of `bases/list-base.ts` (value, reset, restore, `required` validity, `input` then `change` on user action only). If the logic is shared, lift it into a small mixin instead of copying. Form value per OC-5.

### 4.4 Reorder (provisional on OC-2, OC-3, OC-4)

- **Pointer** (OC-2): `DragTracker` (G16a). Mouse/pen: lift after 3 px of movement (HIG). Touch: lift after a long press (`longPressDuration`, `longPressMovement`, `interaction/long-press.ts`), so a swipe still scrolls. The lifted item scales up with a shadow (`:state(lifted)`, tokens), follows the pointer 1:1 (`drag`), the others morph to open the slot under the pointer (`morph`, via `flip.ts`). Autoscroll near the edges of the nearest scroll container (HIG). Drop springs into the slot (`drag`). Escape or `pointercancel` springs back. Off when `gestures` is off or `disabled`; keyboard stays. Optional `haptics`: `navigator.vibrate` on lift.
- **Native DnD** (OC-2 C): when the app marks an item `draggable="true"`, that item uses native HTML drag and drop through the G16b `DragAndDrop` helper instead of the pointer drag (cross-app drags); a native drop inside the collection reorders the same way (cancelable `glass-reorder`, morph).
- **Menu** (OC-3, owner): every item of a `reorderable` collection gets a "more" (three dots) `glass-icon-button` in the top trailing corner (shadow part `more`), which opens a `glass-menu` (S10) with Move earlier, Move later, Move to start, Move to end (disabled at the ends). Labels are attributes on the collection with English defaults (OC-8): `more-label` "More", `move-earlier-label`, `move-later-label`, `move-to-start-label`, `move-to-end-label`. Visibility of the button (owner): attribute `more-button` = `automatic` (default: on hover or keyboard focus within the item; always shown on touch, `(hover: none)` / coarse pointer), `always`, `none` (hidden; the shortcut still works). After a move, focus returns to the moved item's button; the move is announced (OC-8 template).
- **Shortcut** (owner): the menu is the main way; Alt+Arrow (Option+Arrow) also moves the focused item one cell (RTL flipped), Alt+Home/End to the ends. Each menu item shows its shortcut on the trailing side through the menu item shortcut support (`glass-kbd`); earlier/later show the arrow that matches the layout direction.
- **Event and DOM** (OC-4): before each move the collection fires cancelable `glass-reorder`; if not cancelled it moves the light-DOM node itself. Any child order change (app or component) is measured and morphs (S01-b rules), so a framework that cancels and re-renders still gets the morph.

### 4.5 Motion map

| Key | Use | Reduce Motion (Q12) | `motion="none"` |
|---|---|---|---|
| `enter` | Added item fades and scales in (not on first layout) | fade | instant |
| `exit` | `removeItem()` fades and scales out | fade | instant |
| `drag` | Lift, follow, drop spring, spring back | follows the finger; drop without bounce, lift without scale | follows; drop instant |
| `morph` | Other items slide to their new place (FLIP) | crossfade in place | instant |
| `state` | Selection indicator | fade | instant |

## 5. Event decision (P6, P17)

| Event | Kind | Why |
|---|---|---|
| `input`, `change` | native | Selection changed by the user. |
| `click` | native | Item activated (Enter, Space without selection, pointer). |
| `glass-reorder` | custom | No native event reports a changed order. `change` already means selection and carries no from/to; `drop` fires only for native drag and drop, not for the keyboard path or a pointer-driven move. Detail `{ item, from, to, keyboard }` (indices), bubbles, composed, cancelable, fired before the move. |
| `scroll`, `scrollend` | native | Carousel: forwarded on the host as new non-bubbling events from the inner scroll view (the browser's own, as S04). |

The reason text goes into `@fires glass-reorder - …` on `GlassCollection` and into `packages/core/custom-events.json` (`tag: glass-collection`); conventions line 120 moves `glass-reorder` from planned to built.

## 6. `glass-carousel` (C3-15, extra)

### 6.1 Public API

| Kind | Name | Notes |
|---|---|---|
| attr | `label` | Name of the carousel; dev warning when missing (APG). |
| attr | `previous-label`, `next-label` | English defaults (S09-l pattern). |
| attr | `controls` | Prev/next buttons, OC-7: `automatic` (default), `always`, `none`. |
| attr | `snap` | `start` (default, App Store shelf), `center`, `none`. |
| attr | `platform`, `motion`, `motion-*`, `scrolling` (Q13, through the scroll view) | |
| methods | `next()`, `previous()`, `scrollToItem(index)` | One page = the number of fully visible items (App Store). |
| slot | default | Any elements, one slide each. |
| parts | `scroller`, `slide`, `previous`, `next` | |
| CSS | `--glass-carousel-item-size`, `--glass-carousel-gap`, `--glass-carousel-inset` (scroll padding, aligns with content margins) | |
| events | native `scroll`, `scrollend` | |

### 6.2 Structure, ARIA, no-pointer use

- Shadow: `<glass-scroll-view part="scroller" edge-effect="none">` with `scroll-snap-type: x mandatory` (`snap="none"`: off), `scroll-snap-align` per slide, `scroll-padding-inline` = inset. Manual slot assignment: one `<div role="group" aria-roledescription="slide" part="slide">` per child, labelled "n of m" (template attr, OC-8). Host `role="region"`, `aria-roledescription="carousel"`, name from `label` (APG carousel, no auto-rotation, so no live region and no rotation control; our own choice, provisional).
- Keyboard: Tab moves through the slides' own focusable content; focus scrolls the slide into view and snaps. The scroller itself is a Tab stop only when no slide has focusable content (as scroll-view); then Left/Right scroll with the browser (snap applies). Prev/next buttons are native `<button>`s with `aria-controls`, `disabled` at the ends; they page with `scrollBy` (`behavior` from motion).
- RTL: start at the right, buttons and chevrons mirrored, `next()` goes inline-end.

### 6.3 Motion

| Key | Use | Reduce Motion | `motion="none"` |
|---|---|---|---|
| `scroll` | Button paging scroll | `behavior: auto` (jump) | jump |
| `enter`/`exit` | Buttons appear on hover/focus (OC-7) | fade | instant |

`drag` from the registry is the browser's own swipe with snap (Q13); no JS drag.

## 7. Settings honoured

`platform`, `motion` (+ per key), `gestures` (collection pointer reorder), `longPressDuration`, `longPressMovement`, `haptics`, `dir`/`locale`, `focusRing`, `scrolling` (Q13, via scroll view), all at the four resolution steps; tests per setting.

## 8. Stories (G20)

- Collection (`Components/Collection`): Default (photo grid), Layouts (grid, row), Selection (none, single, multiple), Reorder (pointer + keyboard hint), In a form (submit shows FormData), Sizes (columns, min size), States (disabled, RTL iOS and macOS), Long collection (1000 items), AccessibilityIncreaseContrast, AccessibilityReducedTransparency, Reduce Motion.
- Carousel (`Components/Carousel`): Default (App Store shelf of cards), Controls (`automatic`, `always`, `none`), Snap (start, center, none), Mixed content (links in slides), RTL, Reduce Motion, accessibility stories.

## 9. Tests (G21, `tests/components/<name>.test.ts` + fixture)

- Collection: grid keys incl. Ctrl+Home/End, PageUp/Down, ragged last row, RTL; ARIA rows match visual rows after resize; selection modes, Shift/Cmd+A; form submit, reset, restore, `required`; keyboard reorder (event detail, cancel, focus kept, announcement text); pointer reorder (mouse after 3 px, touch long press, Escape, `pointercancel`, `gestures="off"`, `disabled`); morph runs on app reorder, not on first layout or resize; Reduce Motion crossfade, `motion="none"` instant; `removeItem` exit; removal mid-drag leaves no listeners; attribute removal / `null`; axe; webkit + firefox for key paths.
- Carousel: snap after scroll; Tab into slide scrolls it into view; buttons page, disable at ends, RTL; slide labels "n of m" and custom template; `scroll`/`scrollend` on host; Reduce Motion jump; axe.
- Visual snapshots both, light/dark, iOS/macOS, RTL.

## 10. Files

- New: `packages/core/src/components/collection/collection.{ts,styles.ts,stories.ts}`, `components/collection-item/collection-item.{ts,styles.ts}`, `components/carousel/carousel.{ts,styles.ts,stories.ts}`, `interaction/grid-focus.ts`, `motion/flip.ts`, `tests/components/{collection,carousel}.test.ts` + fixtures, unit tests for grid-focus and flip.
- Edit: `components/effect-group/effect-group.ts` (use `flip.ts`), `tokens/metrics.ts` (+ generated), `locale/strings.ts`, `src/index.ts`, `custom-events.json`, `docs/conventions.md` (new section "Grids (S15)" + line 120), `docs/decisions.md` (owner answers + S15 rows), `docs/plan/tracker/index.html` (S15 status), `packages/react/type-tests/types.tsx`, `tests/wrappers/react-ssr.test.ts`, `tests/a11y/a11y.test.ts`, `tests/visual/support/axe.ts`. Wrappers regenerate from the CEM (`bun run wrappers`), no hand edits.

## 11. Open choices

Owner answers (coordinator, 2026-12-23): OC-1 A, OC-2 **C** (own pointer drag; native DnD via G16b when items are `draggable`), OC-3 **changed**: a "more" button with a move menu on each item (section 4.4); plus Alt+Arrow shortcut shown in the menu, button visibility `more-button` (all settled). OC-4 A, OC-5 A, OC-6 A, OC-7 A with `controls` = `automatic` | `always` | `none`, OC-8 A (also the menu and button labels). The table below is the original question list.

| # | Question | Options (A recommended) | Why A | Visual |
|---|---|---|---|---|
| OC-1 | ARIA structure of the collection | A: `grid` with real rows that follow the visual rows (manual slot assignment, rebuilt on resize). B: `listbox` when selectable, `list` otherwise, with 2D arrow keys (as `glass-list`). C: `grid` with one row holding all cells. | Matches registry `role=grid` and APG, valid required children, and cells may hold controls (S13-j says a listbox option cannot). | no |
| OC-2 | How pointer reorder works | A: pointer-driven (DragTracker, long press on touch), item lifts and others slide aside live. B: native HTML drag and drop via the G16b helper (browser ghost image, works across apps). C: both, native only when the app sets items `draggable`. | Only A gives Apple's live slide-aside and works on Android touch; Q20 already chose JS pointer gestures. B leaves the DnD helper for drops from outside. | no |
| OC-3 | Keyboard reorder keys | A: Alt/Option+Arrow moves the focused item one cell, Alt+Home/End to the ends. B: a grab mode (a key picks up, arrows move, Space/Enter drops, Escape cancels). C: the G16b helper model (pick up, Tab to a target, drop). | One step, no mode, no clash with Space = select; C does not fit a grid where Tab leaves it. | no |
| OC-4 | Who changes the DOM order | A: the collection moves the node after a cancelable `glass-reorder`; frameworks cancel and re-render, morph still plays. B: event only, the app always moves the node. | Works with no code in plain HTML, still safe for React/Vue. | no |
| OC-5 | What a collection submits in a form | A: the selected values; with `selection="none"` and `reorderable`, all values in their current order. B: only the selected values (as `glass-list`); order never submitted. | A makes an "order your choices" form work without script. | no |
| OC-6 | Look of a selected item | A: by platform: iOS a round accent checkmark badge in the bottom trailing corner (Photos), macOS an accent rounded highlight behind the item (Finder). B: checkmark badge on both. C: accent ring around the item on both. | Follows the two Apple apps; Apple has no generic rule for custom cells. | yes |
| OC-7 | Carousel prev/next buttons | A: `automatic`: macOS shows round chevron buttons at both ends on hover or keyboard focus (App Store), iOS shows none. B: always shown on both. C: none; Tab and arrow keys only. | Follows App Store per platform; keyboard focus still shows them, so no-pointer use works. | yes |
| OC-8 | Words for announcements and labels (reorder moves, "n of m", Previous/Next) | A: English defaults the app replaces through attributes (S09-l, S32-d). B: required app strings, no built-in words (G16b-a). | Works out of the box like every built component since S09; G16b-a is about the helper, not used for reorder under OC-2/OC-3 A. | no |

## 12. Work plan (coder subagents, in order)

1. Docs (own commit): this spec, owner answers into `decisions.md`, tracker S15 `"progress"`.
2. Groundwork (own commit): `flip.ts` + effect group switch (effect-group tests green), `grid-focus.ts` + unit tests, tokens, strings.
3. `glass-collection-item` + `glass-collection` without reorder: layout, ARIA rows, keys, selection, form (own commit).
4. Collection reorder: keyboard, pointer, `glass-reorder`, morph, enter/exit, Reduce Motion (own commit).
5. `glass-carousel` (own commit). Can run in parallel with 3 and 4 once 2 is in.
6. Final (own commit): exports, `custom-events.json`, CEM + wrappers regenerate, type and SSR tests, a11y test list, conventions section, decisions rows S15-a onward, visual baselines (docker), tracker `"review"` when the PR opens.

## 13. Verify

- Per component: `bun test tests/components/<name>.test.ts` only, output to a scratch file.
- Final full run once: `test:unit`, `typecheck`, `lint:conventions`, `manifest:check`, `tokens:check`, `build` (no wrapper diff), `test:browser`, `test:visual:docker`.
- Definition of done ([registry A4](../component-registry.md#a4-definition-of-done-g23)) ticked per component in the PR.
