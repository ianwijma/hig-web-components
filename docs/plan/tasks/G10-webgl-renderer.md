# G10: WebGL renderer

## Goal

Build the WebGL glass renderer in core. One shared canvas, declared backdrop by default, silent CSS fallback and context loss handling.

## Scope

- WebGL renderer in core (D: Q5), registered with the G8a registry.
- One shared canvas.
- Declared backdrop by default; html-in-canvas opt-in (D: Q6 leaves the source to the developer).
- `webglBackdrop` and `webglMaxSurfaces` settings.
- Context cap and silent CSS fallback.
- Glass over glass falls back to CSS.
- Context loss handling.

## Out of scope

- Surface core and CSS renderer (G8a).
- SVG renderer (G9).
- Auto-pick and watchdog (G11).

## Depends on

- G8a

## Decisions that apply

- Q5: WebGL glass is built into core.
- Q6: the developer chooses what WebGL refracts.
- Q30: every glass component supports all three methods.
- P4: default glass render mode is CSS.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q8: `webglMaxSurfaces` cap (16) and the silent CSS fallback.
- Glass over glass: falls back to CSS.

## Done when

- [ ] A declared-backdrop scene renders on desktop, Android and iPhone.
- [ ] Overlap falls back without wrong pixels.
- [ ] Context loss falls back without wrong pixels.
- [ ] Switching to or from WebGL mid-animation keeps state.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g10-webgl-renderer`
- PR title: `G10: WebGL renderer`
- Thread title: `G10 WebGL renderer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/07 WebGL effects](../../hig/07-webgl-effects.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
- [hig/12 benchmark results](../../hig/12-benchmark-results.md)
