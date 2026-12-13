# G15b: Dialog and modal layer

## Goal

Build the modal layer on native `<dialog>`: focus trap and return, scroll lock, inert background, cancel guard and a modal manager.

## Scope

- `<dialog>` with `close` / `cancel` events.
- Guard through `cancel`.
- Focus trap and focus return.
- Scroll lock.
- `inert` background.
- Modal manager: one modal at a time.

## Out of scope

- Popover layer and adaptive presentation (G15a).
- Sheet detents and drag (S11, G16a).
- The alert and sheet components (S11, S12).

## Depends on

- G15a

## Decisions that apply

- P6: native events only (`close`, `cancel`, `beforetoggle`, `toggle`).
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- P11: gestures come with keyboard alternatives.
- Q12: Reduce Motion turns movement into a fade.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A test modal passes focus tests on the browser floor (Q21).
- [ ] It passes dismissal tests, including the `cancel` guard.
- [ ] It passes scroll-lock tests.
- [ ] The background is `inert` while the modal is open.
- [ ] Only one modal is open at a time.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g15b-dialog-layer`
- PR title: `G15b: Dialog and modal layer`
- Thread title: `G15b Dialog and modal layer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 components, navigation, patterns](../../hig/06-components-navigation-patterns.md)
