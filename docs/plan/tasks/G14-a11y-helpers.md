# G14: Accessibility helpers

## Goal

Build the shared accessibility helpers: a live-region announcer, ARIA across shadow roots, label wiring and detection of user preference modes.

## Scope

- Live-region announcer.
- ARIA across shadow roots (internals reflection).
- Label wiring.
- Detection of reduced transparency, more contrast, forced colours and reduced motion.
- Hooks into the `transparency`, `contrast` and `motion` settings from G3.

## Out of scope

- Form association (G13).
- Applying the modes to glass (G8b).
- The Playwright axe pattern (G21).
- Per-component keyboard and screen reader work.

## Depends on

- G2
- G3

## Decisions that apply

- Q12: Reduce Motion follows Apple's rule.
- P1: settings resolve component, area, global, default.
- P6: native events first.
- Principle "browser default, Apple by config".

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: `transparency` and `contrast` settings.

## Done when

- [ ] Helpers are unit-tested.
- [ ] Axe is clean on the test elements.
- [ ] The four preference modes are detected and react to changes.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g14-a11y-helpers`
- PR title: `G14: Accessibility helpers`
- Thread title: `G14 Accessibility helpers`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
- [hig/03 materials, Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
