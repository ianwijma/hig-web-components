# S37: Sidebar and split 2: sidebar

## Goal

Build the floating sidebar and its rows, on the List base and Row base from S13.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-11 | `glass-sidebar` | Sidebars | Floating inset sidebar, collapse, sizes |
| C5-12 | `glass-sidebar-item` | Sidebars (row) | Icon, label, badge, drop target |

- Sidebar extends the List base (B5, created in S13); item extends the Row base (B5, created in S13).
- Native elements: `<nav>`, `<a>` / `role=treeitem`. Selection through native `change`.
- Resize drag with keyboard alternative; items are drop targets on native DnD events (G16b).
- Not form-associated. No custom events.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- Split view and panes (S36).
- Sidebar app shell (later task).

## Depends on

- S36
- S13
- S18
- S05

Components used from earlier tasks: C3-01 `glass-list` (S13), C3-03 `glass-list-row` base (S13), C3-11 `glass-disclosure-group` (S18), C5-13 `glass-split-view` (S36), C0-10 `glass-badge` (S05), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P14: one tag per variant.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Sidebar collapses, expands and resizes by pointer and keyboard.
- [ ] Items support groups with disclosure, badges and selection.
- [ ] Drop onto an item has a keyboard alternative.

## Suggested names

- Branch: `feat/s37-sidebar`
- PR title: `S37: Sidebar and split 2: sidebar`
- Thread title: `S37 Sidebar and split 2: sidebar`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
