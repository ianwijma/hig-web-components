# S34: Tabs 1: tab bar

## Goal

Build the floating tab bar, its items and the bottom accessory. Create the Tab item base.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-07 | `glass-tab-bar` | Tab bars | Floating tabs, minimise on scroll |
| C5-08 | `glass-tab-bar-item` | Tab bars (item) | Icon, label, badge |
| C5-10 | `glass-tab-accessory` | Tab bars (bottom accessory) | Mini player or bar above tab bar |

- Create the Tab item base (B5): C5-08 (S35 adds C5-09 on it).
- Tab bar: `role=tablist` or `<nav>` (APG tabs), selection via native `change`.
- Minimise on scroll through the G16b hook; drag between tabs with keyboard alternative.
- The `platform` setting covers tvOS and visionOS tab bars.
- Not form-associated. No custom events.
- Used, not built: `glass-surface` (C0-01), `glass-tabler-icon` (C0-03), both from the pilot.

## Out of scope

- Search tab and tab view (S35).
- Tab app shell (later app-shell task).

## Depends on

- S04
- S05

Components used from earlier tasks: C0-07 `glass-scroll-view` (S04), C0-10 `glass-badge` (S05), C0-01 `glass-surface` and C0-03 `glass-tabler-icon` (G24a). Needs G18.

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P14: one tag per variant.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Arrow keys move between tabs; selected tab announced.
- [ ] Tab bar minimises on scroll and restores.
- [ ] Accessory hides and shows with the bar.

## Suggested names

- Branch: `feat/s34-tab-bar`
- PR title: `S34: Tabs 1: tab bar`
- Thread title: `S34 Tabs 1: tab bar`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
