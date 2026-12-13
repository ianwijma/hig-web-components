# G16a: Drag and gestures

## Goal

Build the drag tracker and gesture helpers: velocity, thresholds, rubber band, swipe and a fling that hands its velocity to a spring.

## Scope

- Drag tracker with velocity.
- Thresholds and rubber band.
- Swipe.
- Fling to spring handoff.
- Gestures on by default with keyboard alternatives (D: P11).
- Pointer-driven sheets and swipes (U: Q20).

## Out of scope

- Browser or iOS-style scrolling and scroll hooks (G16b).
- Drag and drop helper (G16b).
- Navigation stack and back swipe (G18).
- The spring solver (G7).

## Depends on

- G3
- G7

## Decisions that apply

- P11: touch gestures on by default, with keyboard alternatives.
- Q12: Reduce Motion; dragging still follows the finger.
- P1: the `gestures` setting resolves component, area, global, default.
- P6: native events first.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven sheets and swipes.

## Done when

- [ ] A drag test element follows the finger 1:1.
- [ ] It settles with the handed-over velocity.
- [ ] Rubber band and thresholds work.
- [ ] A keyboard alternative exists for each gesture.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g16a-drag-gestures`
- PR title: `G16a: Drag and gestures`
- Thread title: `G16a Drag and gestures`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/02 motion](../../hig/02-motion.md)
- [hig/06 components, navigation, patterns](../../hig/06-components-navigation-patterns.md)
