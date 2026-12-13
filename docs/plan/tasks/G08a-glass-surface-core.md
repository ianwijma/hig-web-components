# G8a: Glass surface core and CSS renderer

## Goal

Port the prototype `<glass-surface>` to TypeScript with a renderer registry, one frame loop and the default CSS renderer. Switching renderer mid-animation keeps state.

## Scope

- `<glass-surface>` element.
- Renderer registry and one shared frame loop.
- Live switching with state kept.
- Per-surface renderer override.
- CSS renderer: T1 blur, tint and rim.
- Default method is CSS (D: P4).

## Out of scope

- See-through levels, tint presets, press, 35% dim and accessibility modes (G8b).
- SVG renderer (G9) and WebGL renderer (G10).
- Auto-pick and watchdog (G11).
- Finishing the component to the definition of done (G24a).

## Depends on

- G2
- G3
- G4b
- G7

## Decisions that apply

- P4: default glass render mode is CSS.
- Q30: every glass component supports all three methods.
- P1: renderer resolves component, area, global, default.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- Q29: no copied code; the prototype is our own.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Prototype `glass-switch` behaviour is reproduced in TS.
- [ ] Switching renderer mid-animation keeps state.
- [ ] Per-surface override works.
- [ ] Works in Safari, Chrome and Firefox.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g08a-glass-core`
- PR title: `G8a: Glass surface core and CSS renderer`
- Thread title: `G8a Glass surface core and CSS renderer`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [hig/03 materials, Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
- [hig/11 glass method compatibility](../../hig/11-glass-method-compatibility.md)
