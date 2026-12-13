# S23: Value 1: slider and stepper

## Goal

Build the slider and the stepper as form-associated value controls on native inputs.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-01 | `glass-slider` | Sliders | Pick a value on a track |
| C2-02 | `glass-stepper` | Steppers | Increment and decrement a value |

- Slider wraps `<input type=range>`; glass thumb while dragging.
- Stepper wraps `<input type=number>` plus two buttons.
- Both form-associated: reset, restore, validity (D: Q19).
- Native events only: `input`, `change`, `invalid` (A5). No custom events.
- Used, not built: `glass-surface` (C0-01), `glass-button` (C1-01), both from the pilot.

## Out of scope

- Segmented control and rating (S24).
- Colour picker, which uses the slider (S30).
- Number field (S08).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a), C1-01 `glass-button` (G24b).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: inputs wrap and restyle the browser input.
- Q19: value controls work in a normal HTML form.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.
- P11: gestures on by default, with keyboard alternatives.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Slider thumb follows the pointer 1:1 and supports arrow, Home, End and Page keys.
- [ ] Both controls submit, reset and restore in a form test.
- [ ] Stepper buttons repeat on hold and respect min, max and step.

## Suggested names

- Branch: `feat/s23-slider-stepper`
- PR title: `S23: Value 1: slider and stepper`
- Thread title: `S23 Value 1: slider and stepper`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
