# G16b: Scrolling and drag and drop

## Goal

Build scrolling support (browser by default, iOS-style by config), scroll-linked hooks and a drag and drop helper with a keyboard alternative.

## Scope

- Browser scrolling by default; iOS-style by config (D: Q13), `scrolling` setting.
- Scroll-linked hooks: edge effect, minimise on scroll.
- Drag and drop helper on native DnD events.
- Keyboard alternative for drag and drop.

## Out of scope

- Drag tracker, rubber band and fling (G16a).
- The scroll view component (S04) and the tab bar (S34).
- Reorder, sort and other custom events (decided per component).

## Depends on

- G16a

## Decisions that apply

- Q13: browser scrolling by default; iOS-style by global config.
- P11: gestures on by default, with keyboard alternatives.
- P6: native events (`scroll`, `scrollend`, native DnD events) first.
- P1: settings resolve component, area, global, default.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A scroll hook test passes.
- [ ] A drag and drop test passes with a keyboard alternative.
- [ ] iOS-style scrolling switches on by config.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g16b-scroll-dnd`
- PR title: `G16b: Scrolling and drag and drop`
- Thread title: `G16b Scrolling and drag and drop`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/02 motion](../../hig/02-motion.md)
- [hig/06 components, navigation, patterns](../../hig/06-components-navigation-patterns.md)
