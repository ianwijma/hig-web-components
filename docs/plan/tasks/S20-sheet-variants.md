# S20: Sheets 2: page, form and full-screen sheets

## Goal

Build the page sheet, form sheet and full-screen cover on the sheet base made in S11. Each is its own tag (D: P14).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-13 | `glass-page-sheet` | Sheets (page sheet) | Large centred sheet in regular width |
| C4-14 | `glass-form-sheet` | Sheets (form sheet) | Small centred sheet in regular width |
| C4-15 | `glass-full-screen-cover` | Sheets (full-screen modal) | Covers the whole screen |

- Extend the Dialog base (B5, built in S11); no new base class.
- Native element: `<dialog>` (modal), using the G15b modal manager.
- Not form-associated.
- Custom event: none planned. Reuse `glass-detent-change` from S11 only if it applies (A5, P17).
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- The sheet base, detents and grabber (S11).
- Action sheet and activity view (S21).
- Panels (S22).

## Depends on

- S11

Components used from earlier tasks: C4-12 `glass-sheet` (S11), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: sheet drag on by default, with keyboard alternative.
- P14: one tag per variant.
- P17: start list of custom events.
- Q18: wrap the native element (`<dialog>`).

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven sheets (JS, not scroll snap).
- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Page and form sheets show centred in regular width and fall back to the bottom sheet in compact width.
- [ ] Full-screen cover has focus trap, focus return and scroll lock.
- [ ] Esc and `cancel` guard work as in S11.

## Suggested names

- Branch: `feat/s20-sheet-variants`
- PR title: `S20: Sheets 2: page, form and full-screen sheets`
- Thread title: `S20 Sheets 2: page, form and full-screen sheets`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
