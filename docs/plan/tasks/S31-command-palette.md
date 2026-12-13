# S31: Menus 3: command palette

## Goal

Build the Spotlight-style command palette that searches and runs commands. It is placed after S25 because it needs the search field (D: P7).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-21 | `glass-command-palette` | extra | Spotlight-style search and run commands |

- Extends the Popover base (B5, created in S09).
- Native element: `<dialog>` plus a listbox (G12b engine).
- Not form-associated. Native events only (`input`, `close`, `cancel`); no custom events.
- Marked "extra" (D: P18).

## Out of scope

- Search field (S25), list (S13).
- Search bar in toolbars (S38).

## Depends on

- S25
- S13
- S09

Components used from earlier tasks: C2-04 `glass-search-field` (S25), C3-01 `glass-list` (S13), Popover base (S09), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P7: build order follows dependencies.
- P18: extras are kept and marked "extra".
- Q18: wrap native elements (`<dialog>`).

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Opens with a shortcut and closes on Esc; focus returns to the opener.
- [ ] Typing filters commands; arrows and Enter run one (APG combobox with listbox).
- [ ] Marked "extra" in the CEM and stories.

## Suggested names

- Branch: `feat/s31-command-palette`
- PR title: `S31: Menus 3: command palette`
- Thread title: `S31 Menus 3: command palette`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry build order](../component-registry.md#build-order-d-p7)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
