# S46: Home screen

## Goal

Build the widget card, app icon, shortcut tile and home screen quick actions (with PWA shortcuts too).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C7-01 | `glass-widget` | Widgets | Widget card in all families and modes |
| C7-09 | `glass-shortcut-tile` | App Shortcuts | Shortcut tile in Spotlight style |
| C7-12 | `glass-quick-actions` | Home Screen quick actions | App icon long-press menu; PWA `shortcuts` too |
| C7-13 | `glass-app-icon` | App icons (foundation) | Icon tile: default, dark, clear, tinted |

- Creates the Card base (B5) with C7-01; S47 (C7-02) and S49 (C7-08) reuse it.
- Shortcut tile extends the Button base (B5, from pilot G24b); wraps `<button>`.
- Native: `<article>` (widget), `<img>` (app icon), menu (quick actions, built on `glass-menu`).
- Widget family is an attribute (P16), not separate tags. System experiences follow P10 (`systemApis`): real PWA `shortcuts` plus the in-page look-alike.
- No form association. No custom events.

## Out of scope

- Live Activities (S47), notifications (S48), Control Center and status bars (S49).
- Dock (S52), which reuses the app icon.

## Depends on

- S03
- S10

Components used from earlier tasks: `glass-text` C0-05 (S03), `glass-menu` C4-02 (S10), `glass-surface` C0-01, `glass-tabler-icon` C0-03, `glass-button` C1-01 (used, not built; pilot G24a, G24b).

## Decisions that apply

- P10: real browser feature where one exists, plus an in-page look-alike.
- P6: native events first; custom only if none fits, glass- prefixed.
- P16: widget family and icon mode stay attributes.
- P14: variants are separate tags.
- Q2: scope is everything in the HIG, system experiences included.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Widget renders all families in light, dark and tinted modes.
- [ ] Quick actions open on long-press and by keyboard; PWA `shortcuts` supported when `systemApis` allows.
- [ ] App icon shows default, dark, clear and tinted modes.

## Suggested names

- Branch: `feat/s46-home-screen`
- PR title: `S46: Home screen`
- Thread title: `S46 Home screen`

## Sources

- [Registry tier 7](../component-registry.md#tier-7-system-experiences-16)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
