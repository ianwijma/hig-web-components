# G24b: Pilot: spinner, button and switch

## Goal

Build `glass-spinner`, `glass-button` and `glass-switch` end to end, proving form association, press, drag and a loop animation, and fix the groundwork gaps found.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-09 | `glass-spinner` | Progress indicators (activity) | Indeterminate spinner (needed by the button loading state) |
| C1-01 | `glass-button` | Buttons | Text button; style, role, size, loading |
| C1-06 | `glass-switch` | Toggles (switch) | On/off switch |

- Create the Button base (B5) and the Toggle input base (B5).
- `glass-button` wraps `<button>` and is form-associated (submit, reset).
- `glass-switch` wraps `<input type=checkbox switch>` and is form-associated.
- `glass-spinner` is custom (no native spinner), not form-associated; the button uses it for its loading state.
- Native events only: `click`, `input`, `change`.
- Fix groundwork gaps found. No component-specific workaround stays in groundwork.
- Components used from earlier tasks: `glass-surface` and `glass-tabler-icon` (built in G24a), used, not built.

## Out of scope

- `glass-surface` and `glass-tabler-icon` (G24a).
- Badge and disclosure glyphs (S05).
- React and Vue wrappers (G25, G26).

## Depends on

- G24a

## Decisions that apply

- P7: build order follows dependencies; the spinner moved into the pilot because the button needs it.
- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- P16: look-only variants (style, size, role) stay attributes.
- Q10, Q11: spring solver and motion tokens (spinner loop, switch drag).
- Q18: inputs wrap native inputs.
- Q19: value controls work in a normal HTML form.
- Q30: every glass component supports CSS, SVG and WebGL.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] All three components pass the [registry A4](../component-registry.md#a4-definition-of-done-g23) checklist.
- [ ] Form reset, restore and validity tested for button and switch.
- [ ] Button loading state shows the spinner; spinner loops and follows Reduce Motion.
- [ ] Switch drag follows the finger and settles by spring.
- [ ] No component-specific workaround remains in groundwork.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g24b-pilot-button-switch`
- PR title: `G24b: Pilot: spinner, button and switch`
- Thread title: `G24b Pilot: spinner, button and switch`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Registry tier 1](../component-registry.md#tier-1-core-controls-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 components controls](../../hig/05-components-controls.md)
