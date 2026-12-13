# G13: Form association

## Goal

Build a mixin on `ElementInternals` so value controls work in a plain `<form>`. Add the pattern for wrapping a native input and re-dispatching its native events.

## Scope

- Mixin on `ElementInternals`: value, validity, reset, restore, disabled, labels (D: Q19).
- Pattern for wrapping a native input inside the shadow root (D: Q18).
- Re-dispatch the native `input`, `change` and `invalid` events (D: P6).

## Out of scope

- Any real control (switch, text field and so on; G24b and S tasks).
- Label wiring and ARIA across shadow roots (G14).
- Base element class (G2).

## Depends on

- G2

## Decisions that apply

- Q19: all value controls work in a normal HTML form from day one.
- Q18: inputs wrap and restyle the browser's own inputs.
- P6: native events only; no custom events for value controls.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A test control submits inside a plain `<form>`.
- [ ] It resets and restores.
- [ ] It validates and reports `invalid`.
- [ ] It fires only native events.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g13-form-association`
- PR title: `G13: Form association`
- Thread title: `G13 Form association`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/05 components, controls](../../hig/05-components-controls.md)
