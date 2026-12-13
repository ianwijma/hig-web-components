# S48: Notifications

## Goal

Build the notification banner (with the Web Notifications API too), the notification list item and the grouped stack.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C7-04 | `glass-notification-banner` | Notifications (banner) | Banner that drops in from the top |
| C7-05 | `glass-notification` | Notifications (list item) | Notification in a list or center |
| C7-06 | `glass-notification-stack` | Notifications (grouped stack) | Stacked group that fans out |

- Extends the Message base (B5), created in S43, for C7-04 and C7-05.
- Banner uses a live region plus the Web Notifications API (P10, `systemApis`); in-page look-alike always.
- List item is `<article>`; stack is `<section>`.
- Swipe to dismiss uses the G16 drag tracker with a keyboard alternative (P11).
- No form association. No custom events (swipe-dismiss reports through a native event or is re-checked at build time).

## Out of scope

- Toast and banner (S43).
- Live Activities (S47), system bars (S49).

## Depends on

- S43

Components used from earlier tasks: `glass-toast` C6-10 as Message base (S43), `glass-surface` C0-01 (used, not built; pilot G24a).

## Decisions that apply

- P10: real browser feature where one exists, plus an in-page look-alike.
- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default with keyboard alternatives.
- Q2: scope is everything in the HIG.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Glass over glass: stacked glass cards overlap.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Banner drops in, expands and dismisses by swipe and by keyboard.
- [ ] Web Notifications API is used when `systemApis` allows, with the look-alike otherwise.
- [ ] Stack fans out and collapses; items are reachable by keyboard.

## Suggested names

- Branch: `feat/s48-notifications`
- PR title: `S48: Notifications`
- Thread title: `S48 Notifications`

## Sources

- [Registry tier 7](../component-registry.md#tier-7-system-experiences-16)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
