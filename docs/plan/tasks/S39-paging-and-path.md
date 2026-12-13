# S39: Paging and path

## Goal

Build the page control dots, the paged view and the path control (breadcrumb with menus).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-19 | `glass-page-control` | Page controls | Dots for pages, scrub |
| C5-20 | `glass-page-view` | Page controls (paged view) | Paged scroll with page control |
| C5-21 | `glass-path-control` | Path controls | Breadcrumb path with menus |

- `glass-page-control` is `role=tablist`; glass is optional (registry Glass column).
- `glass-page-view` wraps native scroll snap inside `glass-scroll-view`.
- `glass-path-control` wraps `<nav>` + `<ol>`; each segment can open a `glass-menu`.
- No new shared base class (B5). No form association. No custom events (A5: native `scroll`, `scrollend`, `change`).

## Out of scope

- Carousel (S15) and the scroll view itself (S04).
- Menu core (S10); this task only uses it.
- Tab bars and tab views (S34, S35).

## Depends on

- S04
- S10

Components used from earlier tasks: `glass-scroll-view` C0-07 (S04), `glass-menu` C4-02 (S10), `glass-tabler-icon` C0-03 (used, not built; pilot G24a), `glass-surface` C0-01 (used, not built; pilot G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P7: build order follows dependencies.
- P14, P16: variants are separate tags; look-only variants stay attributes.
- P11: gestures on by default with keyboard alternatives (page scrub).
- Q18: wrap native elements where one exists.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: names and count; test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Page control scrubs by pointer and by arrow keys; selection reported with native events.
- [ ] Page view snaps per page and stays in sync with the page control.
- [ ] Path control opens a menu per segment and works with keyboard only.

## Suggested names

- Branch: `feat/s39-paging-and-path`
- PR title: `S39: Paging and path`
- Thread title: `S39 Paging and path`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
