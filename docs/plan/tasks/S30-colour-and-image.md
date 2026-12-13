# S30: Colour and image

## Goal

Build the colour well, the colour picker panel and the image well.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-12 | `glass-color-well` | Color wells | Swatch that opens a colour picker |
| C2-13 | `glass-color-picker` | Color wells (picker panel) | Grid, spectrum and sliders panel |
| C2-18 | `glass-image-well` | Image wells | Drop or pick an image |

- Colour well wraps `<input type=color>`; opens the colour picker in a popover.
- Colour picker is custom (native has no panel API); uses the slider and segmented control.
- Image well wraps `<input type=file>` with a drop target (native DnD events, keyboard alternative).
- All form-associated (D: Q19). Native events: `input`, `change`, `dragenter`, `drop`. No custom events.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- Accent colour setting itself (G3, G4a).
- Slider and segmented control (S23, S24).

## Depends on

- S23
- S24
- S09

Components used from earlier tasks: C2-01 `glass-slider` (S23), C2-03 `glass-segmented-control` (S24), C4-01 `glass-popover` (S09), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: wrap the native input where it can be styled.
- Q19: value controls work in a normal HTML form.
- P11: gestures on by default, with keyboard alternatives.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (picker panel): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Colour picker edits by grid, spectrum and sliders, and by keyboard.
- [ ] Image well accepts a dropped file and a picked file, with a keyboard path.
- [ ] Form submit, reset and restore pass for all three.

## Suggested names

- Branch: `feat/s30-colour-image`
- PR title: `S30: Colour and image`
- Thread title: `S30 Colour and image`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
