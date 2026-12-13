# S04: Layout: separator and scroll view

## Goal

Build a thin separator and a scroll view with the scroll edge effect.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-06 | `glass-separator` | Layout (divider) | Thin 1 pt divider, inset options |
| C0-07 | `glass-scroll-view` | Scroll views | Scroll area with edge effect |

- Native elements: `<hr>` (separator), native overflow (scroll view).
- `edge-effect` is an attribute (appearance), not a variant tag (D: P16).
- Browser scrolling by default; iOS-style by config (D: Q13).
- Native events only: `scroll`, `scrollend` (A5). Not form-associated.

## Out of scope

- Scroll-linked hooks and iOS-style scrolling engine (G16b).
- Lists, collections and carousels that sit inside a scroll view (S13, S15).
- Toolbar minimise on scroll (tier 5).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a).

## Decisions that apply

- P5: components are built on Lit.
- P6: native events first; custom only if none fits, glass- prefixed.
- P16: look-only variants stay attributes.
- Q13: browser scrolling by default, iOS-style by config.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Separator supports inset options and works in RTL.
- [ ] Scroll view shows the edge effect, off by attribute.
- [ ] Keyboard scrolling works and focus is reachable.

## Suggested names

- Branch: `feat/s04-layout`
- PR title: `S04: Layout: separator and scroll view`
- Thread title: `S04 Layout: separator and scroll view`

## Sources

- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/01 foundations](../../hig/01-foundations.md)
