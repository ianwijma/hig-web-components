# S19: Menus 2: menu buttons, context and edit menus

## Goal

Build the pull-down button, pop-up button, context menu and edit menu on top of the menu core.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-05 | `glass-pull-down-button` | Pull-down buttons | Button that opens an action menu |
| C4-06 | `glass-pop-up-button` | Pop-up buttons | Pick one option from a menu |
| C4-07 | `glass-context-menu` | Context menus | Right-click or long-press menu |
| C4-08 | `glass-edit-menu` | Edit menus | Cut, copy, paste on selection |

- Extends the Button base (B5) for C4-05 and C4-06. Uses the menu core from S10.
- Native: `<button commandfor>`, `<select>` (base-select where supported), `contextmenu` event, native menu by default for edit menu.
- Pop-up button is form-associated. Native events: `beforetoggle`, `toggle`, `command`, `click`, `change`.
- Context menu follows the `contextMenu` setting and edit menu the `editMenu` setting: browser default, Apple by config.

## Out of scope

- Menu core (S10, used not built).
- Menu bar and dock (tier 8).
- Command palette (S31).

## Depends on

- S10

Components used from earlier tasks: C1-01 `glass-button` base (G24b), C4-02 `glass-menu` (S10), C4-01 `glass-popover` Popover base (S09).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: each button kind is its own tag.
- P11: long-press gestures have keyboard alternatives.
- Principle "browser default, Apple by config": native menus by default.
- Q19: pop-up button works in a normal HTML form.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Pull-down opens from click and keyboard and morphs from its source.
- [ ] Pop-up button submits its chosen value in a native form.
- [ ] Context and edit menus follow their settings (browser default first).
- [ ] Long-press and keyboard (Menu key, Shift+F10) both open the context menu.

Note (owner, S19-3): "Pull-down opens from click and keyboard and morphs from its source" is met for click and keyboard. The morph part waits on [G31](G31-glass-morph-engine.md), the glass morph engine; S19 keeps the S10-i scale and fade.

## Suggested names

- Branch: `feat/s19-menu-buttons-and-context-menus`
- PR title: `S19: Menus 2: menu buttons, context and edit menus`
- Thread title: `S19 Menus 2: menu buttons, context and edit menus`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry A2, settings](../component-registry.md#a2-configuration-system-g3)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
