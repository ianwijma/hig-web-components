# G19: Localisation helpers

## Goal

Wrap `Intl` once so every component formats dates, numbers and lists the same way, and reads text direction from `dir` and `lang`.

## Scope

- `Intl` wrappers for dates, numbers and lists.
- Calendars and first weekday.
- Text direction from `dir` / `lang`.

## Out of scope

- Date and time pickers (S27 to S29 and the Date base).
- Layout and logical-property inset hooks (G17).
- Translated UI strings.

## Depends on

- G1

## Decisions that apply

- P1: setting resolution order component, area, global, default.
- P5: components are built on Lit.
- Q24: one package; side-effect-free import for tree shaking.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Date and number format tests pass in 3 locales, including one RTL.
- [ ] List, calendar and first-weekday helpers tested.
- [ ] Direction read from `dir` and `lang` in a test.
- [ ] Side-effect-free import (D: Q24).
- [ ] Public API documented in the CEM (G22 rules if merged, else JSDoc).

## Suggested names

- Branch: `feat/g19-localisation`
- PR title: `G19: Localisation helpers`
- Thread title: `G19 Localisation helpers`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
