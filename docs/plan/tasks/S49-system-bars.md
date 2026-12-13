# S49: System bars

## Goal

Build the Control Center tile, the App Intents snippet card, and mock iOS status bar and home indicator.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C7-07 | `glass-control-tile` | Controls (Control Center) | Toggle or action tile |
| C7-08 | `glass-snippet` | Snippets | App Intents result card |
| C7-10 | `glass-status-bar` | Status bars | Mock iOS status bar |
| C7-11 | `glass-home-indicator` | Status bars / Layout (home indicator) | Mock home indicator bar |

- Control tile extends the Button base (B5) and the Toggle button (C1-05 base); native `<button>`; form-associated for the toggle (G13, Q19).
- Snippet extends the Card base (B5, created in S46); native `<article>`.
- Status bar and home indicator are custom, with no glass; they use G17 safe-area insets.
- System experiences follow P10 (`systemApis`): in-page look-alike.
- No custom events (native `change`, `click`).

## Out of scope

- Widget, quick actions (S46); notifications (S48).
- Window chrome and menu bar (S51, S52).

## Depends on

- S07
- S46

Components used from earlier tasks: `glass-toggle-button` C1-05 (S07), `glass-widget` Card base C7-01 (S46), `glass-button` C1-01, `glass-surface` C0-01, `glass-tabler-icon` C0-03 (used, not built; pilot G24a, G24b).

## Decisions that apply

- P10: real browser feature where one exists, plus an in-page look-alike.
- P6: native events first; custom only if none fits, glass- prefixed.
- Q19: toggle tiles work in a normal HTML form.
- P14: variants are separate tags.
- Q2: scope is everything in the HIG.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Control tile toggles or runs an action, with form value for the toggle.
- [ ] Snippet card renders content and actions.
- [ ] Status bar and home indicator are decorative (hidden from screen readers) and respect safe areas.

## Suggested names

- Branch: `feat/s49-system-bars`
- PR title: `S49: System bars`
- Thread title: `S49 System bars`

## Sources

- [Registry tier 7](../component-registry.md#tier-7-system-experiences-16)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
