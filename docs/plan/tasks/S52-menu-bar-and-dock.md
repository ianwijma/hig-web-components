# S52: Desktop 2: menu bar and dock

## Goal

Build the in-window menu bar with extras and the dock with magnify, bounce and dock menus.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C8-03 | `glass-menu-bar` | The menu bar | In-window menu bar and extras |
| C8-04 | `glass-dock` | Dock menus | Dock with magnify, bounce, dock menu |

- Menu bar is `role=menubar`; menus come from the menu core created in S10; roving focus from G12b.
- Dock is `<nav>`; items are `glass-app-icon` from S46; dock menu is a `glass-menu`.
- No new shared base class (B5). No form association. No custom events (menus use `command` / `click`, P6).
- Tier 8 is opt-in fake window chrome (Q2). G27 is related but not a dependency.

## Out of scope

- Window and window controls (S51).
- Context and edit menus (S19).
- Home screen quick actions (S46).

## Depends on

- S10
- S46

Components used from earlier tasks: `glass-menu` C4-02 (S10), `glass-app-icon` C7-13 (S46), `glass-surface` C0-01 (used, not built; pilot G24a).

## Decisions that apply

- Q2: scope is everything in the HIG; fake window chrome is in scope, opt-in only.
- P6: native events first; custom only if none fits, glass- prefixed.
- P3: default platform is automatic.
- P14: variants are separate tags.
- Q12: Reduce Motion becomes a fade; no bounce.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Menu bar follows the APG menubar pattern with arrow keys and typeahead.
- [ ] Dock magnifies on pointer move, bounces on request, and opens a dock menu.
- [ ] Reduce Motion removes bounce and magnify movement.

## Suggested names

- Branch: `feat/s52-menu-bar-dock`
- PR title: `S52: Desktop 2: menu bar and dock`
- Thread title: `S52 Desktop 2: menu bar and dock`

## Sources

- [Registry tier 8](../component-registry.md#tier-8-desktop-and-window-chrome-4)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry A3, motion map](../component-registry.md#a3-motion-map-g7)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
