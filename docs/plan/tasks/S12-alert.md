# S12: Dialogs 1: alert

## Goal

Build the alert: title, message, up to three buttons, plus an `alert()` helper.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C4-16 | `glass-alert` | Alerts | Title, message, up to 3 buttons, `alert()` helper |

- Uses the Dialog base (B5) from S11.
- Native: `<dialog>`. Built on G15b. Not form-associated.
- Native events: `close`, `cancel`. No custom events.
- The `alert()` helper returns a promise for the chosen button.

## Out of scope

- Action sheet and activity view (later tasks).
- Sheet (S11).
- Toast and banner (tier 6).

## Depends on

- S11

Components used from earlier tasks: C1-01 `glass-button` (G24b), C0-01 `glass-surface` (G24a), C4-12 Dialog base (S11).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P7: build order follows dependencies.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Glass over glass: WebGL cannot sit between two glass layers.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Modal focus trap, Esc handling and focus return work.
- [ ] Three buttons stack or sit side by side by width, with a default and a destructive role.
- [ ] `alert()` helper resolves with the chosen action.
- [ ] Screen readers announce it as an alert dialog.

## Suggested names

- Branch: `feat/s12-alert`
- PR title: `S12: Dialogs 1: alert`
- Thread title: `S12 Dialogs 1: alert`

## Sources

- [Registry tier 4](../component-registry.md#tier-4-overlays-and-menus-21)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
