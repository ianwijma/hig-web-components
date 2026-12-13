# S32: Toolbars

## Goal

Build the toolbar family: top, bottom and macOS window toolbars, plus item groups. Create the Toolbar base.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-01 | `glass-toolbar` | Toolbars | Top bar with items and overflow |
| C5-02 | `glass-bottom-toolbar` | Toolbars (bottom) | Bottom bar of actions |
| C5-03 | `glass-window-toolbar` | Toolbars (macOS window) | Titlebar toolbar with drag region |
| C5-04 | `glass-toolbar-group` | Toolbars (item groups) | Groups items into one glass capsule |

- Create the Toolbar base (B5): C5-01, C5-02, C5-03 (S33 and tier 9 extend it).
- Native element: `role=toolbar` (APG toolbar pattern); overflow uses the menu core.
- Items merge and morph through `glass-effect-group`.
- Scroll-linked behaviour through the G16b hooks; layout through G17.
- Not form-associated. Native events only; no custom events.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- Navigation bar and stack (S33).
- Search bar in toolbars (S38).
- Fake window frame (tier 8).

## Depends on

- S01
- S04
- S06
- S10

Components used from earlier tasks: C0-02 `glass-effect-group` (S01), C0-07 `glass-scroll-view` (S04), C1-04 `glass-button-group` (S06), C4-02 `glass-menu` (S10), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: one tag per variant.
- P7: build order follows dependencies.
- Q18: wrap the native element where one exists.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (toolbar lists them in stories): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Roving focus across items; overflow items reachable by keyboard.
- [ ] Group items morph into one capsule and back.
- [ ] Window toolbar drag region and inactive-window state work.

## Suggested names

- Branch: `feat/s32-toolbars`
- PR title: `S32: Toolbars`
- Thread title: `S32 Toolbars`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
