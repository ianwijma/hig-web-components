# G25: React wrappers

## Goal

Generate React wrappers from the CEM. No per-component hand work; regenerating is one command.

## Scope

- Generator reads the CEM (G22).
- Props, native events, custom events and slots as children.
- Regenerate is one command.
- Pilot components (G24a, G24b) are the first output.

## Out of scope

- Vue wrappers (G26).
- Changing the CEM rules (G22).
- Hand-written per-component wrapper code.

## Depends on

- G22
- G24b

## Decisions that apply

- P5: components are built on Lit.
- P6: native events first; custom only if none fits, glass- prefixed.
- P17: custom event list starts with detent change, reorder, sort, swipe action, refresh, push, pop.
- Q24: one package; side-effect-free import for tree shaking.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Wrappers for the pilot components build.
- [ ] Wrappers type-check.
- [ ] Wrappers pass a smoke test.
- [ ] Regenerate is one command.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g25-react-wrappers`
- PR title: `G25: React wrappers`
- Thread title: `G25 React wrappers`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
