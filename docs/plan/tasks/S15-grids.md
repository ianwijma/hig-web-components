# S15: Grids: collection and carousel

## Goal

Build the collection (grid or row of items with reorder) and the snap-scrolling carousel.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-05 | `glass-collection` | Collections | Grid or row of items, reorder |
| C3-15 | `glass-carousel` | extra | Horizontal shelf of cards, snap scroll |

- Native: `role=grid` (collection), scroll snap (carousel).
- Collection is optionally form-associated. Built on G12b, G16a and G16b (drag and drop helper).
- Native events: `change` (selection), native DnD events, `scroll`, `scrollend`.
- Custom event candidate: `glass-reorder` (D: P17). Re-check against native events first.

## Out of scope

- Swipe actions (S14).
- Page control and page view (tier 5).
- Activity view that uses a collection (later task).

## Depends on

- S04

Components used from earlier tasks: C0-07 `glass-scroll-view` (S04).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P17: `glass-reorder` is a candidate custom event.
- P18: carousel is a kept extra.
- Q13: browser scrolling by default.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Reorder works by drag and by keyboard, and items morph into place.
- [ ] Grid arrow key navigation works in RTL.
- [ ] Carousel snaps and is operable without a pointer.
- [ ] Reorder event decision recorded in the CEM.

## Suggested names

- Branch: `feat/s15-grids`
- PR title: `S15: Grids: collection and carousel`
- Thread title: `S15 Grids: collection and carousel`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
