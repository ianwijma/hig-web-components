# G22: Custom elements manifest

## Goal

Make the Custom Elements Manifest the single source for docs and wrappers. Fix the JSDoc rules and run the analyzer in CI.

## Scope

- JSDoc conventions for attributes, properties, events, slots, parts, CSS properties and base class.
- Events marked native or custom.
- CEM analyzer run in CI.
- Manifest is the single source for docs and wrappers.

## Out of scope

- Storybook docs page (G20).
- React and Vue wrapper generators (G25, G26).
- Component APIs themselves (S tasks).

## Depends on

- G1

## Decisions that apply

- P5: components are built on Lit.
- P6: native events first; custom only if none fits, glass- prefixed.
- P17: custom event list starts with detent change, reorder, sort, swipe action, refresh, push, pop.
- P14: variants are separate tags.
- Q23: tag prefix is `glass-`.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Manifest validates in CI.
- [ ] Manifest lists every public API of the test element.
- [ ] Native and custom events are distinguishable in the manifest.
- [ ] JSDoc rules written down for component authors.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g22-custom-elements-manifest`
- PR title: `G22: Custom elements manifest`
- Thread title: `G22 Custom elements manifest`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
