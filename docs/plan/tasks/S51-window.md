# S51: Desktop 1: window and window controls

## Goal

Build the opt-in window frame with title bar and key or inactive states, and the traffic light window controls (or an Electron or Tauri inset slot).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C8-01 | `glass-window` | Windows | Frame, title bar, body, bottom bar, key/inactive states |
| C8-02 | `glass-window-controls` | Windows (traffic lights) | Close, minimise, zoom; or Electron/Tauri inset slot |

- Creates the Window base (B5) for C8-01; S57 reuses it for C9-09.
- Window controls extend the Button base (B5); native `<button>` x3.
- Window frame is `<section>`; its toolbar is `glass-window-toolbar` from S32. Glass applies to the toolbar.
- Uses G17 for window active/inactive state and titlebar insets.
- Tier 8 is opt-in fake window chrome (Q2). G27 (native helper) is related but not a dependency.
- No form association. No custom events.

## Out of scope

- Window toolbar (S32), menu bar and dock (S52).
- visionOS window (S57).
- Native window materials helper (G27).

## Depends on

- S32

Components used from earlier tasks: `glass-window-toolbar` C5-03 (S32), `glass-button` C1-01 base (used, not built; pilot G24b).

## Decisions that apply

- Q2: scope is everything in the HIG; fake window chrome is in scope, opt-in only.
- Q9: native window materials are an optional helper for Electron and Tauri.
- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- Q22: no special work for Linux Tauri.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels (window toolbar).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Window shows key and inactive looks and follows the window active state.
- [ ] Controls render close, minimise, zoom with hover glyphs, or an inset slot for Electron or Tauri.
- [ ] Nothing renders as window chrome unless the app opts in.

## Suggested names

- Branch: `feat/s51-window`
- PR title: `S51: Desktop 1: window and window controls`
- Thread title: `S51 Desktop 1: window and window controls`

## Sources

- [Registry tier 8](../component-registry.md#tier-8-desktop-and-window-chrome-4)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
- [hig/10 Figma metrics](../../hig/10-figma-metrics.md)
