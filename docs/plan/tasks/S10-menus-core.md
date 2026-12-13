# S10: Menus 1: menu core

## Goal

Build the glass menu with items, sections and submenus. Pull-down, pop-up, context and edit menus build on it later.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-02 | `glass-menu` | Menus | Menu with items, sections, submenus |
| C4-03 | `glass-menu-item` | Menus (item) | Action, toggle or submenu item |
| C4-04 | `glass-menu-section` | Menus (group) | Group with optional title, icon row |

- Creates the menu core used by S19, S31, S32, S39, S46, S52.
- Uses the Popover base (B5) from S09 and the roving focus engine (G12b).
- Native: `popover` + `role=menu`, `role=menuitem`, `role=group`. Not form-associated.
- Native events only: `beforetoggle`, `toggle`, `command`, `click`.

## Out of scope

- Pull-down, pop-up, context and edit menus (S19).
- Command palette (S31).
- Menu bar and dock (tier 8).

## Depends on

- S03
- S09

Components used from earlier tasks: C0-14 `glass-kbd` (S03), C0-01 `glass-surface` (G24a), C0-03 `glass-tabler-icon` (G24a), Popover base from C4-01 `glass-popover` (S09).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P7: build order follows dependencies.
- P14: item and section are separate tags.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Glass over glass: WebGL cannot sit between two glass layers.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Arrow keys, typeahead, Esc and submenu keys work.
- [ ] Toggle items and action items report through native events.
- [ ] Submenus open and close with correct focus return.

## Suggested names

- Branch: `feat/s10-menus-core`
- PR title: `S10: Menus 1: menu core`
- Thread title: `S10 Menus 1: menu core`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
