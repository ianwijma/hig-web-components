# G8b: Glass levels and accessibility modes

## Goal

Add see-through levels, tint, press glow and the clear-level dim to the glass surface, plus Reduce Transparency and Increase Contrast.
## Scope

- See-through levels (about five presets, D: P15) from frosted to clear.
- Tint and press.
- 35% dim for the clearest level.
- Reduce Transparency and Increase Contrast through a media query plus a manual attribute.

## Out of scope

- Surface core, registry and CSS renderer (G8a).
- SVG and WebGL renderers (G9, G10).
- The Storybook toolbar entry for levels (G20).

## Depends on

- G8a

## Decisions that apply

- P15: glass gets about five levels; `glassLevel` is a setting on three levels.
- P1: setting resolves component, area, global, default.
- Q30: every glass component supports all three methods.
- P4: default glass render mode is CSS.
- G8b-a, G8b-b, G8b-c, G8b-d: five levels, ramp values, default `regular`, clear-level dim.
- Q7: `transparency` and `contrast` settings, global only.

## Confirmed

Level names, count, look and default (D: G8b-a..d) and the accessibility settings (D: Q7) are decided. Nothing is open.

## Done when

- [x] Levels exist (D: G8b-a..d).
- [x] Switching level mid-animation keeps state.
- [x] Tint, press and the 35% dim for the clearest level work.
- [x] Reduce Transparency and Increase Contrast work by media query and attribute.
- [x] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g08b-glass-levels`
- PR title: `G8b: Glass levels and accessibility modes`
- Thread title: `G8b Glass levels and accessibility modes`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/03 materials, Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
