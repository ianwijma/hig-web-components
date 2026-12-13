# S07: Toggles

## Goal

Build the toggle button, checkbox, radio, radio group and chip. The switch is done in the pilot.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C1-05 | `glass-toggle-button` | Toggles (button style) | Button that stays on or off |
| C1-07 | `glass-checkbox` | Toggles (checkbox) | Check, uncheck, mixed |
| C1-08 | `glass-radio` | Toggles (radio button) | One option in a group |
| C1-09 | `glass-radio-group` | Toggles (radio group) | Groups radios, one value |
| C1-10 | `glass-chip` | extra | Small selectable or removable tag |

- Extends the Button base (C1-05, C1-10) and the Toggle input base (C1-07, C1-08), both from the pilot.
- Native: `<button aria-pressed>`, `<input type=checkbox>`, `<input type=radio>`, `<fieldset>`.
- All form-associated (chip when selectable). Native events: `input`, `change`, `invalid`.

## Out of scope

- `glass-switch`: done in G24b, used not built.
- Segmented control and rating (tier 2).
- Token field that uses chips (tier 2).

## Depends on

- G25
- G26

Components used from earlier tasks: C1-01 `glass-button` base (G24b), C1-06 `glass-switch` Toggle input base (G24b), C0-03 `glass-tabler-icon` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: radio and radio group are separate tags.
- P18: chip is a kept extra.
- Q18: wrap the native input.
- Q19: all value controls work in a normal HTML form.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Each control submits its value in a native form and resets with it.
- [ ] Checkbox supports the mixed state.
- [ ] Radio group has arrow key roving focus.
- [ ] Chip can be selected or removed.

## Suggested names

- Branch: `feat/s07-toggles`
- PR title: `S07: Toggles`
- Thread title: `S07 Toggles`

## Sources

- [Registry tier 1](../component-registry.md#tier-1-core-controls-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
