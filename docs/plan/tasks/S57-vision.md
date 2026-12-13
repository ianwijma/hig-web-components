# S57: Vision: ornament and window

## Goal

Build the visionOS ornament (floating bar on a window edge) and the visionOS glass window with grabber and close dot.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C9-08 | `glass-ornament` | Ornaments | Floating bar attached to a window edge |
| C9-09 | `glass-vision-window` | Windows (visionOS) | Glass window with grabber and close dot |

- Ornament extends the Toolbar base (B5, created in S32); native `role=toolbar`.
- Vision window extends the Window base (B5, created in S51); native `<section>`; drag to move uses G16.
- Both are glass (registry).
- No form association. No custom events.

## Out of scope

- Toolbars (S32) and the desktop window (S51).
- Menu bar and dock (S52).

## Depends on

- S32
- S51

Components used from earlier tasks: `glass-toolbar` C5-01 base (S32), `glass-window` C8-01 base (S51), `glass-surface` C0-01 (used, not built; pilot G24a).

## Decisions that apply

- Q2: scope is everything in the HIG, Vision Pro patterns included.
- P6: native events first; custom only if none fits, glass- prefixed.
- P11: drag gestures are on by default with keyboard alternatives (move window).
- P14: variants are separate tags.
- Q30: glass works in all three renderers.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Glass over glass: ornament sits on a glass window.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Ornament attaches to any window edge and shows hover state.
- [ ] Vision window moves by grabber drag and by keyboard, and closes with the close dot.
- [ ] Both reuse their bases with no copied code.

## Suggested names

- Branch: `feat/s57-vision`
- PR title: `S57: Vision: ornament and window`
- Thread title: `S57 Vision: ornament and window`

## Sources

- [Registry tier 9](../component-registry.md#tier-9-tvos-watchos-and-visionos-patterns-9)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
