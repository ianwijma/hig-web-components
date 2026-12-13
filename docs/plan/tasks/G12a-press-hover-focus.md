# G12a: Press, hover and focus ring

## Goal

Build the press controller, hover handling and focus ring that button-like components share.

## Scope

- Press controller for pointer, touch and keyboard, with cancel on drag-out.
- Hover gated by `(hover: hover)`.
- Focus ring, browser or Apple (A2 `focusRing`, global only, default `browser`).

## Out of scope

- Roving focus, listbox, typeahead and key maps (G12b).
- Drag and gestures (G16a).
- Form association (G13).
- Motion tokens themselves (G7).

## Depends on

- G2
- G7

## Decisions that apply

- Principle "browser default, Apple by config": focus ring is the browser's by default.
- P6: native events first; custom only if none fits, `glass-` prefixed.
- Q12: Reduce Motion turns movement into a fade.
- P11: gestures on by default, with keyboard alternatives.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A button-like test element passes keyboard tests.
- [ ] The same element passes pointer tests, including cancel on drag-out.
- [ ] Hover effects do not run on touch-only devices.
- [ ] The focus ring switches between browser and Apple by config.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g12a-press-focus`
- PR title: `G12a: Press, hover and focus ring`
- Thread title: `G12a Press, hover and focus ring`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Registry A3, motion map](../component-registry.md#a3-motion-map-g7)
- [Decisions](../../decisions.md)
- [hig/05 components, controls](../../hig/05-components-controls.md)
