# S35: Tabs 2: search tab and tab view

## Goal

Build the search tab that expands into search, and the in-window tab view for macOS and iPad.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-09 | `glass-search-tab` | Tab bars (search tab) | Tab that expands into search |
| C5-16 | `glass-tab-view` | Tab views | In-window tabs over a pane |

- Search tab extends the Tab item base (B5, created in S34); wraps `role=tab` plus `<search>`.
- Tab view uses the segmented control and the box; `role=tablist`.
- Selection through native `change`. Not form-associated. No custom events.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- Tab bar and items (S34).
- Search field itself (S25) and search bar (S38).

## Depends on

- S34
- S25
- S24
- S18

Components used from earlier tasks: C5-08 `glass-tab-bar-item` (S34), C2-04 `glass-search-field` (S25), C2-03 `glass-segmented-control` (S24), C3-10 `glass-box` (S18), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: one tag per variant.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (search tab): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Search tab expands and collapses with a morph; focus moves into the field.
- [ ] Tab view follows the APG tabs pattern with arrow keys.
- [ ] Reduce Motion replaces the morph with a fade.

## Suggested names

- Branch: `feat/s35-search-tab-tab-view`
- PR title: `S35: Tabs 2: search tab and tab view`
- Thread title: `S35 Tabs 2: search tab and tab view`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
