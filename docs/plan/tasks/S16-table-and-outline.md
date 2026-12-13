# S16: Tables and trees 1: table and outline view

## Goal

Build the sortable, resizable multi-column table and the outline view (tree table with disclosure).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-06 | `glass-table` | Lists and tables (columns) | Sortable, resizable multi-column table |
| C3-07 | `glass-outline-view` | Outline views | Tree table with disclosure |

- Native: `<table>` (table), `role=treegrid` (outline view). Optionally form-associated.
- Native event: `change` (selection).
- Custom event candidate: `glass-sort` (D: P17). Re-check against native events first.
- Outline view builds on the table and the triangle glyph C0-11.

## Out of scope

- Column view and single-column tree (S17).
- List, section and row (S13).
- Chart (G29 and later).

## Depends on

- S13
- S05

Components used from earlier tasks: C3-01 `glass-list` (S13), C0-11 `glass-disclosure-triangle` (S05).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P17: `glass-sort` is a candidate custom event.
- Q12: Reduce Motion becomes a fade.
- Q19: selectable controls work in a normal HTML form.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Sorting works by click and keyboard, and the sort state is announced.
- [ ] Column resize works by drag and by keyboard.
- [ ] Outline rows expand and collapse with arrow keys.
- [ ] Sort event decision recorded in the CEM.

## Suggested names

- Branch: `feat/s16-table-and-outline`
- PR title: `S16: Tables and trees 1: table and outline view`
- Thread title: `S16 Tables and trees 1: table and outline view`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/10 Figma metrics](../../hig/10-figma-metrics.md)
