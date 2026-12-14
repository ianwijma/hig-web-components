# G7: Motion foundation

## Goal

Build the spring solver, the motion tokens that generate CSS `linear()`, the Reduce Motion rule and the shared motion map every component declares.

## Scope

- Spring solver (D: Q10, own small closed form, prototype shape, no library).
- Motion tokens from one TS source to CSS `linear()` (D: Q11): a token is written as duration + bounce (presets smooth, snappy, bouncy) or as raw stiffness / damping / mass. Both forms supported.
- Reduce Motion rule (D: Q12): move becomes fade, no bounce, drag still follows the finger.
- Shared motion map (registry A3) every component declares: `enter`, `exit`, `press`, `state`, `drag`, `scroll`, `morph`, `loop`.
- Rule from hig/02: gesture or interruptible = JS spring, else CSS `linear()`.

## Out of scope

- Using the map in real components (each component task).
- Drag tracker and fling handoff (G16a).
- Glass surface animations (G8a, G8b).

## Depends on

- G2
- G3
- G4b

## Decisions that apply

- Q10: spring solver as own small closed form, no library.
- Q11: motion tokens as duration + bounce (presets smooth, snappy, bouncy) or raw stiffness / damping / mass; one TS source generates CSS `linear()`.
- Q12: Reduce Motion follows Apple's rule.
- Q27: current prototype motion values are good enough to start.
- Q29: no copied code.
- P1: apps override a motion token per component through G3 (`motion` setting).

## Unconfirmed items it builds on

None.

## Done when

- [ ] A test element declares enter, exit, press, state and drag.
- [ ] All five run and can be interrupted.
- [ ] All five switch to fades under Reduce Motion.
- [ ] Motion tokens generate CSS `linear()` from one TS source.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g07-motion-foundation`
- PR title: `G7: Motion foundation`
- Thread title: `G7 Motion foundation`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A3, motion map](../component-registry.md#a3-motion-map-g7)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/02 motion](../../hig/02-motion.md)
