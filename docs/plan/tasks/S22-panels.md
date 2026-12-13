# S22: Panels

## Goal

Build the floating macOS panel and its dark HUD variant on a non-modal `<dialog>`.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-19 | `glass-panel` | Panels | Floating movable, resizable panel |
| C4-20 | `glass-hud-panel` | Panels (HUD) | Dark translucent panel for media apps |

- Panel is the base for the HUD panel (registry Depends: C4-19 base).
- Extends the Dialog base (B5, built in S11).
- Native element: `<dialog>` non-modal (`show()`, not `showModal()`).
- Drag to move and resize with keyboard alternatives (P11).
- Not form-associated. Custom events: none planned.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- Modal sheets and dialogs (S11, S12, S20, S21).
- Window chrome (tier 8, S51, S52).

## Depends on

- S11

Components used from earlier tasks: C0-01 `glass-surface` (G24a), Dialog base from C4-12 `glass-sheet` (S11).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P14: one tag per variant.
- Q18: wrap the native element.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (HUD panel only): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Panel moves and resizes by pointer and by keyboard.
- [ ] Panel does not block the page behind it (no `inert`, no scroll lock).
- [ ] HUD panel works in light and dark and in all three renderers.

## Suggested names

- Branch: `feat/s22-panels`
- PR title: `S22: Panels`
- Thread title: `S22 Panels`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
