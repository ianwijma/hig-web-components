# G28: TV focus engine

## Goal

Build the focus engine the tvOS components need: D-pad spatial focus, focus lift and parallax, and a remote key map.

## Scope

- D-pad spatial focus.
- Focus lift and parallax.
- Remote key map.
- Needed by tier 9 components, for example C7-16 (S53, S55, S56).

## Out of scope

- The tvOS components themselves (S53, S55, S56).
- Roving focus and listbox engine (G12b).
- Motion runner (G7).

## Depends on

- G7
- G12b

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- Q2: scope is everything in the HIG, including TV patterns.
- Q12: Reduce Motion turns movement into a fade.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A grid of test tiles moves focus by arrow keys.
- [ ] The focused tile lifts.
- [ ] Parallax and lift respect Reduce Motion.
- [ ] Remote key map tested.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g28-tv-focus-engine`
- PR title: `G28: TV focus engine`
- Thread title: `G28 TV focus engine`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A3, motion map](../component-registry.md#a3-motion-map-g7)
- [Registry tier 9](../component-registry.md#tier-9-tvos-watchos-and-visionos-patterns-9)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
