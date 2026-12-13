# S28: Pickers 2: calendar and clock picker

## Goal

Build the inline month calendar and the macOS analogue clock picker on the Date base from S27.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-08 | `glass-calendar` | Pickers (date, inline graphical) | Month calendar to pick a date |
| C2-11 | `glass-clock-picker` | Pickers (macOS graphical time) | Analogue clock to pick a time |

- Extend the Date base (B5, created in S27).
- Both custom (the native calendar cannot be styled); form-associated (D: Q19).
- Calendar: month swipe by drag with keyboard alternative; APG grid pattern.
- Clock: drag the hands with keyboard alternative.
- Native events: `input`, `change`. No custom events.
- Locale through G19.

## Out of scope

- Wheel pickers (S27).
- Compact date and time pickers that open these in a popover (S29).

## Depends on

- S27

Components used from earlier tasks: Date base (S27). Needs G12, G13, G16, G19.

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- Q18: custom only where the browser one cannot be styled.
- Q19: value controls work in a normal HTML form.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Calendar respects locale first weekday, min, max and disabled dates.
- [ ] Calendar month swipe follows the finger and has button and key alternatives.
- [ ] Clock picks hour and minute by pointer and by keyboard.
- [ ] Form submit, reset and restore pass.

## Suggested names

- Branch: `feat/s28-calendar-clock`
- PR title: `S28: Pickers 2: calendar and clock picker`
- Thread title: `S28 Pickers 2: calendar and clock picker`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
