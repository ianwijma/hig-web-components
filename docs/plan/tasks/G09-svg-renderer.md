# G9: SVG renderer

## Goal

Build the SVG lens glass renderer (T2) for Chromium. It detects support by engine and steps down on WebKit and Firefox.

## Scope

- SVG lens renderer registered with the G8a renderer registry.
- Chromium only.
- Engine check by engine, not `CSS.supports` (hig/12 bug 4).
- Reports "not supported" on WebKit and Firefox and steps down to CSS.

## Out of scope

- Surface core and CSS renderer (G8a).
- WebGL renderer (G10).
- Auto-pick and watchdog (G11).

## Depends on

- G8a

## Decisions that apply

- Q30: every glass component supports all three methods; the app developer picks.
- P4: default glass render mode is CSS.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- Q29: no copied code.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Renders in Chromium.
- [ ] Reports "not supported" on WebKit and Firefox.
- [ ] Steps down to the CSS renderer without wrong pixels.
- [ ] Switching to or from SVG mid-animation keeps state.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g09-svg-renderer`
- PR title: `G9: SVG renderer`
- Thread title: `G9 SVG renderer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Decisions](../../decisions.md)
- [hig/03 materials, Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
- [hig/11 glass method compatibility](../../hig/11-glass-method-compatibility.md)
- [hig/12 benchmark results](../../hig/12-benchmark-results.md)
