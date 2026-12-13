# S13: Lists 1: list, section and row

## Goal

Build the list base and list (plain, grouped, inset grouped), the list section and the list row with leading, trailing and accessory parts.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-01 | `glass-list` | Lists and tables | List; style plain, grouped, inset grouped |
| C3-02 | `glass-list-section` | Lists and tables (section) | Header, footer, rows group |
| C3-03 | `glass-list-row` | Lists and tables (row) | Row with leading, trailing, accessory |

- Creates the List base (C3-01, later C3-09, C5-11) and the Row base (C3-03, later C3-18, C5-12).
- Native: `<ul>` / `role=listbox`, `<li role=group>`, `<li>`.
- Optionally form-associated when selectable. Native event: `change` (selection).
- List style is an attribute (D: P16).

## Out of scope

- Swipe actions and form row (S14).
- Table, outline, column view, tree (S16, S17).
- Sidebar lists (tier 5).

## Depends on

- S04
- S05

Components used from earlier tasks: C0-07 `glass-scroll-view` (S04), C0-12 `glass-disclosure-chevron` (S05), C0-03 `glass-tabler-icon` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P16: list style stays an attribute.
- Q19: selectable lists work in a normal HTML form.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] All three list styles render in iOS and macOS sizes.
- [ ] Selection (single and multiple) works by keyboard and pointer and fires `change`.
- [ ] Rows support leading, trailing and accessory slots.
- [ ] Long lists stay responsive.

## Suggested names

- Branch: `feat/s13-lists-core`
- PR title: `S13: Lists 1: list, section and row`
- Thread title: `S13 Lists 1: list, section and row`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
