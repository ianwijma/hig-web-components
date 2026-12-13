# S54: TV 2: player controls

## Goal

Build video player controls: transport bar, scrubber and info panel, replacing the native video controls.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C9-07 | `glass-player-controls` | Playing video / Live-viewing apps | Transport bar, scrubber, info panel |

- Wraps `<video>` with its native controls replaced; native media events drive state (`play`, `pause`, `timeupdate`, `volumechange`).
- Scrubber uses `glass-slider` from S23; buttons use `glass-button`.
- No new shared base class (B5). Not form-associated here. No custom events.
- Glass is on (registry); platform is all, so keyboard and touch work as well as TV remote.

## Out of scope

- The TV focus engine (G28) and TV keyboard (S53).
- Slider itself (S23).
- Lockups and top shelf (S55, S56).

## Depends on

- S23

Components used from earlier tasks: `glass-slider` C2-01 (S23), `glass-button` C1-01 and `glass-surface` C0-01 (used, not built; pilot G24a, G24b).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: wrap the native `<video>`.
- Q2: scope is everything in the HIG.
- Q12: Reduce Motion becomes a fade.
- Q30: glass works in all three renderers.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Glass over glass: controls sit over video and other glass.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Play, pause, seek, volume and fullscreen work by pointer, keyboard and screen reader.
- [ ] Scrubber follows the finger 1:1 while dragging and shows buffered range.
- [ ] Controls hide while playing and return on input.
- [ ] Info panel opens and closes with focus handled.

## Suggested names

- Branch: `feat/s54-player-controls`
- PR title: `S54: TV 2: player controls`
- Thread title: `S54 TV 2: player controls`

## Sources

- [Registry tier 9](../component-registry.md#tier-9-tvos-watchos-and-visionos-patterns-9)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components and controls](../../hig/05-components-controls.md)
