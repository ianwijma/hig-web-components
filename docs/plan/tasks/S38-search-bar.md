# S38: Search: search bar and scope bar

## Goal

Build the search bar that sits in a toolbar or sidebar with suggestions, and the scope bar that narrows a search.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-17 | `glass-search-bar` | Search fields (placement) / Searching | Search in toolbar or sidebar with suggestions |
| C5-18 | `glass-scope-bar` | Search fields (scope bar) | Narrow search to a scope |

- Scope bar extends the Segmented base (B5, created in S24); wraps radio inputs; form-associated (D: Q19).
- Search bar wraps `<search>`; suggestions open in a popover.
- Native events: `input`, `change`, `beforetoggle`, `toggle`. No custom events.

## Out of scope

- Search field (S25), search tab (S35), command palette (S31).
- Toolbar family (S32).

## Depends on

- S25
- S09
- S32
- S24

Components used from earlier tasks: C2-04 `glass-search-field` (S25), C4-01 `glass-popover` (S09), C5-01 `glass-toolbar` (S32), C2-03 `glass-segmented-control` base (S24).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: wrap native elements.
- Q19: value controls work in a normal HTML form.
- P14: one tag per variant.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Search bar expands from its collapsed state with a morph and shows suggestions.
- [ ] Scope bar changes scope by keyboard and pointer.
- [ ] Scope bar submits, resets and restores in a form test.

## Suggested names

- Branch: `feat/s38-search-bar`
- PR title: `S38: Search: search bar and scope bar`
- Thread title: `S38 Search: search bar and scope bar`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
