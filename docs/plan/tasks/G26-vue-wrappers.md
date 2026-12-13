# G26: Vue wrappers

## Goal

Generate Vue wrappers from the CEM, including `v-model` on form controls. Regenerating is one command.

## Scope

- Generator reads the CEM (G22).
- Props, native events, custom events and slots.
- `v-model` on form controls through native `input` and `change` (D: Q19, P6).
- Regenerate is one command.
- Pilot components (G24a, G24b) are the first output.

## Out of scope

- React wrappers (G25).
- Changing the CEM rules (G22).
- Hand-written per-component wrapper code.

## Depends on

- G22
- G24b

## Decisions that apply

- P5: components are built on Lit.
- P6: native events first; custom only if none fits, glass- prefixed.
- P17: custom event list starts with detent change, reorder, sort, swipe action, refresh, push, pop.
- Q19: all value controls work in a normal HTML form.
- Q24: one package; side-effect-free import for tree shaking.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Wrappers for the pilot components build.
- [ ] Wrappers type-check.
- [ ] Wrappers pass a smoke test.
- [ ] `v-model` works on `glass-switch` in a test.
- [ ] Regenerate is one command.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g26-vue-wrappers`
- PR title: `G26: Vue wrappers`
- Thread title: `G26 Vue wrappers`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
