# G18: Navigation and app state

## Goal

Provide the navigation stack model and app-state helpers that navigation components build on. The router speaks events only.

## Scope

- Navigation stack model.
- Push and pop through the Navigation API and View Transitions where present.
- Router by events only (U: Q20).
- Selection model.
- Undo manager with a labelled stack.
- Restore-state hooks.

## Out of scope

- Navigation bar, tab bar and sidebar components (tier 5 S tasks).
- Drag tracker and swipe engine (G16a).
- Motion runner (G7).
- Localised labels (G19).

## Depends on

- G7
- G16a

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: touch gestures on by default, with keyboard alternatives.
- P17: `glass-push` / `glass-pop` only if the Navigation API is missing.
- Q12: Reduce Motion turns movement into a fade.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven sheets and swipes in JS; router by events only.

## Done when

- [ ] Push/pop test with back swipe and keyboard back.
- [ ] Undo stack test with labels.
- [ ] Restore-state hook test.
- [ ] Navigation API used where present; fallback path tested.
- [ ] Side-effect-free import (D: Q24).
- [ ] Public API documented in the CEM (G22 rules if merged, else JSDoc).

## Suggested names

- Branch: `feat/g18-navigation-state`
- PR title: `G18: Navigation and app state`
- Thread title: `G18 Navigation and app state`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
- [hig/02 motion](../../hig/02-motion.md)
