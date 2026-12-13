# S11: Sheets 1: sheet

## Goal

Build the dialog base and the bottom sheet with detents, grabber and drag to dismiss.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-12 | `glass-sheet` | Sheets | Bottom sheet with detents and grabber |

- Creates the Dialog base (B5, C4-12 to C4-20), used by S12 and later dialogs and sheets.
- Native: `<dialog>`. Built on G15b and G16a. Not form-associated.
- Native events: `close`, `cancel`, `beforetoggle`, `toggle`.
- Custom event candidate: `glass-detent-change` (D: P17). Re-check against native events first.

## Out of scope

- Page sheet, form sheet, full-screen cover, action sheet, activity view (later tasks).
- Alert (S12).
- Navigation stack router (later task).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: touch gestures on by default, with keyboard alternatives.
- P17: `glass-detent-change` is a candidate custom event.
- Q12: Reduce Motion becomes a fade, dragging still follows the finger.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven sheets and swipes.
- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Glass over glass: WebGL cannot sit between two glass layers.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Detents snap, with keyboard alternatives for drag.
- [ ] Drag to dismiss follows the finger 1:1 and settles with velocity.
- [ ] Focus trap, return and scroll lock work on the browser floor.
- [ ] Detent event decision recorded in the CEM.

## Suggested names

- Branch: `feat/s11-sheet`
- PR title: `S11: Sheets 1: sheet`
- Thread title: `S11 Sheets 1: sheet`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/02 motion](../../hig/02-motion.md)
