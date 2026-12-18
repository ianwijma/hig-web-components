# S07 spec: Toggles

Task: [S07](../tasks/S07-toggles.md). Registry rows C1-05, C1-07, C1-08, C1-09, C1-10, bases B5 (Button base, Toggle input base). Items marked **Q1** to **Q8** were answered as decisions S07-a to S07-h (section 8). Further choices follow rule P19 and get rows S07-i onward.

## 1. Goal

Five tier 1 components on the pilot bases: `glass-toggle-button`, `glass-checkbox`, `glass-radio`, `glass-radio-group`, `glass-chip` (extra, P18). All are form-associated (the chip only when selectable), fire only native `input`, `change`, `invalid` (P6), wrap the native element (Q18) and work in a plain `<form>` (Q19).

## 2. Shared rules

Same as [S03 spec section 2](S03-text-and-images.md#2-shared-rules-all-four): files `src/components/<name>/<name>.ts|.styles.ts|.stories.ts`, tests `tests/components/<name>.test.ts` + `<name>-fixture.ts`, `static tagName`, no register on import, tokens only (`metrics.ts` `SIZES` + `bun run tokens`), light/dark via `light-dark()`, `:state(more-contrast)`, forced colours (conventions §16), logical properties, full JSDoc, pre-upgrade properties win. Plus: exports in `src/index.ts`, unit test file in `package.json` `test:unit` if it is a unit test, `tests/a11y/a11y.test.ts`, `tests/visual/support/axe.ts`, `packages/react/type-tests/types.tsx`, `tests/wrappers/react-ssr.test.ts`, visual baselines via `test:visual:update` (docker).

## 3. `glass-toggle-button` (C1-05)

- `GlassToggleButton extends GlassButtonBase`; inner `<button part="base" aria-pressed>`. Keeps the button attributes (`variant`, `button-role`, `control-size`, `glass-level`, `accent`, `platform`, `renderer`, `motion`).
- Base change: `GlassButtonBase` gets an optional pressed/toggle hook so the button and chip share it (no copy). `type` is fixed to `button` (never submits).
- Model like a checkbox: `pressed` attribute = default (`defaultPressed`), `pressed` property = current. **Q6** names.
- Form: `name`, `value` (default `"on"`); submits `value` while on, nothing while off; reset to default; restore `'on'`/`'off'`. No `required`.
- Click / Space / Enter toggle, then `input` (composed) and `change` on the host. Disabled and loading: no toggle.
- On look: **Q4**. States: `pressed` plus the button states.
- APG: Button (toggle).

## 4. `glass-checkbox` (C1-07)

- `GlassCheckbox extends GlassToggleInputBase`, `renderInput()` (plain checkbox, no role).
- Mixed: `indeterminate` property and attribute (native name). The wrapped input gets `.indeterminate`; `aria-checked="mixed"` comes from the native input. A user toggle clears it (native). Form value while mixed = by `checked` (native). Not reset by a form reset (native). State `:state(indeterminate)`.
- Glyph: check and dash drawn as inline SVG paths or Tabler `check` / `minus` (no Apple artwork).
- Label: **Q2**. Look on iOS: **Q1**.
- Motion: `press`, `state` (fill fade + mark). Reduce Motion: fade.
- APG: Checkbox (incl. mixed).

## 5. `glass-radio` (C1-08)

- Wraps `<input type="radio">`. The Toggle input base gets an input `type` option (`checkbox` default, `radio`) instead of a copied class.
- A radio does not uncheck itself on click (native). Checking one unchecks the others of its group. Group = same `glass-radio-group` parent, else same `name` in the same form owner (or same root when formless), like native radios; we do it in JS because each native input sits in its own shadow root.
- Form: **Q3**. Validity: `required` on any radio of a group makes the group invalid while none is checked (native).
- Keyboard without a group: arrow keys move and select among same-name radios (native). Tab stop: the checked radio, else the first (native).
- Label and look: as checkbox (**Q1**, **Q2**).

## 6. `glass-radio-group` (C1-09)

- Native element: `<fieldset part="base">` with `<legend>` from a `label` slot / attribute; `role="radiogroup"` on the fieldset.
- `RovingFocusController` over its enabled radios; orientation attribute `vertical` (default) / `horizontal`; arrows move focus and select (APG Radio group), wrap like native, RTL flips Left/Right. One Tab stop.
- `disabled` disables all radios (fieldset). `required`, `name`, `value` (the checked radio's value): **Q3**.
- Fires `input` and `change` as they bubble from the radios (no own events).

## 7. `glass-chip` (C1-10, extra)

- `GlassChip extends GlassButtonBase` sharing the toggle hook from section 3. Inner `<button aria-pressed>` when `selectable`, plain otherwise.
- `selectable`: like the toggle button (form value, reset, restore, `input`, `change`).
- `removable`: a trailing remove button (Tabler `x`, own accessible name from a localised string or `remove-label`), Delete / Backspace on the chip also removes. Fires `glass-remove` only; the app removes the chip and moves focus (S07-e).
- Leading icon slot `icon`. Look: **Q7**. Glass optional (registry): **Q8**.

## 8. Decisions (answers to Q1 to Q8)

| Q | Decision | Row |
|---|---|---|
| Q1 | iOS uses the macOS look (rounded-square checkbox, radio dot) at iOS sizes | S07-a |
| Q2 | Checkbox and radio carry their own label: default slot, trailing, clicking it toggles | S07-g |
| Q3 | Radios submit (native). The group passes `name`, `disabled`, `required` to its radios and exposes `value` (get and set) | S07-d |
| Q4 | Toggle button on = `bordered-tinted` look (accent tint, accent label); off = the set `variant` | S07-h |
| Q5 | Remove button (and Delete / Backspace) only fires `glass-remove` (bubbles, composed, not cancelable, CEM reason: no native event fits). The app removes the chip; the chip never removes itself. No exit motion owned by the chip | S07-e |
| Q6 | State name `pressed`: `pressed` attribute = default (`defaultPressed`), `pressed` property = current, `:state(pressed-on)` or similar must not clash with the base's `pressed` press state (pick a clear state name, e.g. `on`, and document it) | S07-f |
| Q7 | Chip: gray capsule; selected = accent fill, white label | S07-b |
| Q8 | Chip flat by default; `variant="glass"` opt-in, like the button | S07-c |

Consequences for sections 3 to 7: the chip's focus after removal is the app's job (document it); the chip has no `exit` motion entry. Labels (S07-g): `<label part="label"><slot></slot></label>` trailing; the wrapped input is named by the slotted text plus any outer `<label>`/`aria-label`.

## 9. Verify

- Per component: `bun run` the single browser test file for it, then at the end one full run: unit, typecheck, `lint:conventions`, build (CEM + wrappers regenerate with no diff), a11y, visual (`test:visual:docker`), output to scratchpad.
- Done-when items of the task each have a test: form submit and reset per control, checkbox mixed, radio group arrow roving (LTR and RTL), chip select and remove.
- Tracker: S07 `"status":"done"` (owner's instruction).

## 10. Work plan

1. Groundwork (own commit): `GlassButtonBase` toggle hook (shared by toggle button and chip: pressed model, `aria-pressed`, form value/reset/restore, `input` + `change`), `GlassToggleInputBase` input `type` option (`radio`) and a label slot helper, new `SIZES` / colour tokens for checkbox, radio, chip (`bun run tokens`), any `a11y`/`interaction` helper needed. Existing switch and button tests must still pass.
2. Components A: `glass-toggle-button`, `glass-chip`.
3. Components B: `glass-checkbox`, `glass-radio`, `glass-radio-group`.
4. Final: CEM, wrappers, react type-tests, react-ssr test, a11y list, axe support, conventions/decisions rows, visual baselines, full run, screenshots.
