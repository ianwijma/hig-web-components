# G1: Package conventions

## Goal

Write down the rules every component follows and enforce them with a lint or CI check. This is the base for every later task.

## Scope

- Folder per component, file names and tag names.
- Slot and part names.
- Attribute versus property rules.
- Side-effect-free imports for tree shaking (D: Q24).
- Events (D: P6): use native events (`input`, `change`, `toggle`, `beforetoggle`, `close`, `cancel`, `command`, `invalid`, `scroll`, `scrollend`, `focus`, `blur`). A custom event only when none fits, named `glass-*`, listed in the CEM with the reason.
- One tag per variant (D: P14), shared base classes allowed.
- A conventions page in the repo.

## Out of scope

- The base element class (G2).
- The CEM analyzer setup and JSDoc rules (G22).
- The full per-component checklist (G23).

## Depends on

- None

## Decisions that apply

- Q23: tag prefix is `glass-`.
- Q24: one package, tree shaking drops what is unused.
- P6: native events first; custom only if none fits, `glass-` prefixed.
- P14: variants are separate tags.
- P16: a look-only variant stays an attribute.
- P17: start list of custom events (detent change, reorder, sort, swipe action, refresh, push, pop).

## Unconfirmed items it builds on

None.

## Done when

- [ ] A conventions page exists.
- [ ] A lint or CI check enforces the file layout.
- [ ] The check enforces the `glass-` prefix (D: Q23).
- [ ] The check enforces that every custom event is `glass-` prefixed and documented.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g01-package-conventions`
- PR title: `G1: Package conventions`
- Thread title: `G1 Package conventions`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
