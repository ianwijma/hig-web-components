# S21: Dialogs 2: action sheet and activity view

## Goal

Build the action sheet (bottom stack or popover) and the activity view (Web Share first, own share sheet by config).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-17 | `glass-action-sheet` | Action sheets | Choices; bottom stack or popover |
| C4-18 | `glass-activity-view` | Activity views | Share: Web Share first, own sheet on config |

- Extend the Dialog base (B5, built in S11).
- Native elements: `<dialog>` for the action sheet; `navigator.share` for the activity view.
- Activity view follows the `share` setting (A2): Web Share by default, own sheet by config.
- macOS: action sheet shows as an alert, share as a share menu.
- Not form-associated. Custom events: none planned.
- Used, not built: `glass-surface` (C0-01), `glass-button` (C1-01), both from the pilot.

## Out of scope

- Sheet base (S11), alert (S12), sheet variants (S20).
- Popover base (S09) and collection internals (S15).

## Depends on

- S11
- S09
- S15

Components used from earlier tasks: C4-12 `glass-sheet` (S11), C4-01 `glass-popover` (S09), C3-05 `glass-collection` (S15), C1-01 `glass-button` (G24b).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P10: real browser feature where one exists, plus in-page look-alike.
- P14: one tag per variant.
- Q18: wrap the native element.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven sheets.
- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Action sheet works as bottom stack and as popover; cancel action always present.
- [ ] Activity view calls `navigator.share` first and falls back as the `share` setting says.
- [ ] Test covers the fallback when Web Share is missing.

## Suggested names

- Branch: `feat/s21-action-sheet-activity-view`
- PR title: `S21: Dialogs 2: action sheet and activity view`
- Thread title: `S21 Dialogs 2: action sheet and activity view`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry A2, settings](../component-registry.md#a2-configuration-system-g3)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
