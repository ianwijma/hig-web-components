# S33: Navigation bar and stack

## Goal

Build the navigation bar (large title, back button) and the push/pop navigation stack with back swipe.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-05 | `glass-nav-bar` | Toolbars (navigation bar) | Title, large title collapse, back button |
| C5-06 | `glass-nav-stack` | (implied by navigation bars) | Push/pop container with back swipe |

- Nav bar extends the Toolbar base (B5, created in S32).
- Nav stack uses the Navigation API and View Transitions through G18; back swipe through G16a with keyboard and button alternatives (P11).
- Custom events `glass-push` / `glass-pop` only if the Navigation API is missing (A5, P17). Otherwise native `navigate`.
- Native elements: `<header>` / `<nav>`. Not form-associated.

## Out of scope

- Toolbar family (S32).
- Tab bars (S34), settings shells (later app-shell task).

## Depends on

- S32

Components used from earlier tasks: C5-01 `glass-toolbar` base (S32), C0-01 `glass-surface` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P17: `glass-push` / `glass-pop` start as candidates.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: router by events only; pointer-driven swipes.
- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (nav bar items): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [x] Large title collapses on scroll.
- [x] Push and pop animate and keep history in sync; back swipe follows the finger.
- [x] Any custom event is justified in the CEM, or none ships. (None ships, S33-g.)

## Suggested names

- Branch: `feat/s33-nav-bar-stack`
- PR title: `S33: Navigation bar and stack`
- Thread title: `S33 Navigation bar and stack`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
