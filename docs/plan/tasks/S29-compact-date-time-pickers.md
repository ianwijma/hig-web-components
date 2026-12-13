# S29: Pickers 3: compact date and time pickers

## Goal

Build the compact date picker and time picker: a field that opens a popup with the calendar or wheels.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-06 | `glass-date-picker` | Pickers (date, compact) | Date field that opens a calendar |
| C2-07 | `glass-time-picker` | Pickers (time, compact) | Time field with popup |

- Extend the Date base (B5, created in S27).
- Wrap `<input type=date>` and `<input type=time>`; popup is a popover holding the calendar (C2-08) or wheels (C2-09).
- Both form-associated (D: Q19). Native events: `input`, `change`, `invalid`; popup uses `beforetoggle` / `toggle`. No custom events.
- Locale through G19.

## Out of scope

- Calendar and clock (S28), wheels (S27).
- Popover base (S09).

## Depends on

- S28
- S09

Components used from earlier tasks: C2-08 `glass-calendar` (S28), C2-09 `glass-date-wheel-picker` (S27), C4-01 `glass-popover` (S09).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: wrap the native input.
- Q19: value controls work in a normal HTML form.
- P14: one tag per variant (date and time are separate).

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (popup): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Typing in the field and picking in the popup stay in sync.
- [ ] Popup closes on Esc and outside click; focus returns to the field.
- [ ] Form submit, reset and restore pass.

## Suggested names

- Branch: `feat/s29-compact-date-time-pickers`
- PR title: `S29: Pickers 3: compact date and time pickers`
- Thread title: `S29 Pickers 3: compact date and time pickers`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
