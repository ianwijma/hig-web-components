# S09: Popovers and help

## Goal

Build the popover base and popover, the tooltip, and the popover and inline tips.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-01 | `glass-popover` | Popovers | Anchored bubble; sheet in compact |
| C4-09 | `glass-tooltip` | Help tags (inside Buttons, Toolbars) | Short hint on hover or focus |
| C4-10 | `glass-popover-tip` | Offering help (popover tip) | Tip bubble pointing at a control |
| C4-11 | `glass-inline-tip` | Offering help (inline tip) | Tip shown in the content flow |

- Creates the Popover base (B5), also used by S10 and S31 (C4-02, C4-21).
- Native: `popover` (popover, popover-tip), `popover=hint` with `title` fallback (tooltip), `<aside>` (inline tip).
- Built on G15a. Native events only: `beforetoggle`, `toggle`. Not form-associated.

## Out of scope

- Menu (S10) and command palette (S31).
- Sheets and dialogs (S11, S12).
- Toast (tier 6).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a), C0-03 `glass-tabler-icon` (G24a), C1-01 `glass-button` (G24b).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: tip variants are separate tags.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Glass over glass: WebGL cannot sit between two glass layers.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Popover opens from `commandfor`, closes on light dismiss and Esc, and always sets `position-anchor`.
- [ ] Popover becomes a sheet in compact width.
- [ ] Tooltip shows on hover and focus and is reachable by keyboard users.
- [ ] Tips can be dismissed.

## Suggested names

- Branch: `feat/s09-popovers-and-help`
- PR title: `S09: Popovers and help`
- Thread title: `S09 Popovers and help`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/03 materials and Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
