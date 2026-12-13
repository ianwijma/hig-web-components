# S17: Tables and trees 2: column view and tree

## Goal

Build the Finder-style column view and the single-column tree.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-08 | `glass-column-view` | Column views | Finder-style column browser |
| C3-09 | `glass-tree` | extra | Single-column tree (no table columns) |

- `glass-tree` extends the List base (B5) made in S13.
- Native: composed listboxes (column view), `role=tree` (tree). Optionally form-associated.
- Native event: `change` (selection). No custom events.
- Uses the roving focus engine (G12b).

## Out of scope

- Table and outline view (S16).
- Sidebar (tier 5).
- Navigation stack (tier 5).

## Depends on

- S13
- S05

Components used from earlier tasks: C3-01 `glass-list` List base (S13), C0-11 `glass-disclosure-triangle` (S05).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: tree is its own tag, not a list attribute.
- P18: tree is a kept extra.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Column view opens new columns on selection and arrow keys move across columns.
- [ ] Tree expands and collapses by keyboard and exposes the tree role tree to assistive tech.
- [ ] Selection fires `change`.

## Suggested names

- Branch: `feat/s17-column-view-and-tree`
- PR title: `S17: Tables and trees 2: column view and tree`
- Thread title: `S17 Tables and trees 2: column view and tree`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
