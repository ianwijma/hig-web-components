# S27: Pickers 1: wheel pickers

## Goal

Build the wheel picker, the date and time wheels and the countdown picker. Create the Wheel base and the Date base.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-05 | `glass-picker` | Pickers (wheel) | Scrolling value wheels |
| C2-09 | `glass-date-wheel-picker` | Pickers (date and time, wheels) | Date and time as wheels |
| C2-10 | `glass-countdown-picker` | Pickers (countdown timer) | Hours and minutes up to 23:59 |

- Create the Wheel base (B5): C2-05, C2-09, C2-10.
- Create the Date base (B5: Intl, min/max, value format); S28 and S29 extend it.
- Custom wheels (no native wheel); scroll and drag with keyboard alternatives (P11).
- All form-associated (D: Q19). Native events: `input`, `change`. No custom events.
- Locale formatting through G19.

## Out of scope

- Calendar and clock picker (S28).
- Compact date and time pickers (S29).

## Depends on

- G25
- G26

Components used from earlier tasks: none from S tasks. Needs G12, G13, G16, G19.

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P14: one tag per variant.
- Q18: custom only where the browser one cannot be styled (no native wheel).
- Q19: value controls work in a normal HTML form.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (optional glass highlight band): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Wheels follow the finger, fling with velocity and snap to a value.
- [ ] Keyboard (arrows, typeahead) and screen reader work (APG spinbutton or listbox).
- [ ] Date base tests cover locale, min, max and value format.
- [ ] Form submit, reset and restore pass.

## Suggested names

- Branch: `feat/s27-wheel-pickers`
- PR title: `S27: Pickers 1: wheel pickers`
- Thread title: `S27 Pickers 1: wheel pickers`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
