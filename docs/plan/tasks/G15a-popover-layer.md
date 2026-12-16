# G15a: Popover layer

## Goal

Build the top-layer popover layer on native `popover` with CSS anchor positioning and adaptive presentation as a sheet in compact width.

## Scope

- Native `popover` with events `beforetoggle` / `toggle`.
- CSS anchor positioning (always set `position-anchor`).
- Invokers via `commandfor`.
- Light dismiss and Esc.
- Adaptive presentation: popover becomes a sheet in compact width.

## Out of scope

- `<dialog>`, focus trap, scroll lock and modal manager (G15b).
- Roving focus and key maps (G12b).
- The popover components (S09) and the sheet component (S11).

## Depends on

- G7
- G12b
- G14

## Decisions that apply

- P6: native events only; no custom events here.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- P11: gestures come with keyboard alternatives.
- Q12: Reduce Motion turns movement into a fade.

## Unconfirmed items it builds on

- G15a-b: the default of the `sheetBy` setting (`window` or `container`), see [open-questions.md](../../open-questions.md). Built with `window` for now.

## Done when

- [x] A test popover passes focus tests on the browser floor (Q21).
- [x] It passes dismissal tests (light dismiss, Esc).
- [x] Anchor positioning works with `position-anchor` set.
- [x] It becomes a sheet in compact width.
- [x] Only native events fire.
- [x] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g15a-popover-layer`
- PR title: `G15a: Popover layer`
- Thread title: `G15a Popover layer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 components, navigation, patterns](../../hig/06-components-navigation-patterns.md)
