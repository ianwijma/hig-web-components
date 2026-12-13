# S26: Search and text 2: digit entry and keyboard accessory

## Goal

Build the digit entry (PIN or code) and the glass bar that sits above the on-screen keyboard.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-16 | `glass-digit-entry` | Digit entry views | Fixed digit code or PIN entry |
| C2-19 | `glass-keyboard-accessory` | Virtual keyboards | Glass bar above the OS keyboard |

- Digit entry wraps `<input autocomplete=one-time-code>`; form-associated (D: Q19). Same tag covers web OTP.
- Keyboard accessory is custom, placed with `visualViewport`; not form-associated.
- Uses the layout hooks from G17.
- Native events only (`input`, `change`). No custom events.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- TV keyboard (C9-05, later tier 9 task).
- Text field family (S08) and search (S25).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: wrap the native input.
- Q19: value controls work in a normal HTML form.
- P3: default platform is automatic (touch = iOS, mouse = macOS).

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (keyboard accessory): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Digit entry accepts paste and one-time-code autofill, and moves focus between digits.
- [ ] Digit entry submits, resets and restores in a form test.
- [ ] Keyboard accessory follows the on-screen keyboard and hides without one.

## Suggested names

- Branch: `feat/s26-digit-entry-keyboard-accessory`
- PR title: `S26: Search and text 2: digit entry and keyboard accessory`
- Thread title: `S26 Search and text 2: digit entry and keyboard accessory`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
