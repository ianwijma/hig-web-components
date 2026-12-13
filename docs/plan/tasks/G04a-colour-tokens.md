# G4a: Colour tokens and token pipeline

## Goal

Build the token pipeline: one TypeScript source that generates CSS custom properties. Start with colour.

## Scope

- Token pipeline: one TS source generates CSS custom properties.
- 12 accents in 4 variants.
- Labels, fills and backgrounds.
- Light and dark values.
- Accent as a setting on three levels (D: P13): global, area, component. Values: Apple system blue (default), the browser accent colour, or a custom colour.

## Out of scope

- Type scale, spacing, radii and size sets (G4b).
- The config system that carries the accent setting (G3).
- Optional Inter font (G6).

## Depends on

- G1

## Decisions that apply

- P13: accent is a setting on all three levels.
- Q25: apps set an accent colour; shapes, spacing and glass stay Apple-like.
- Q1: iOS and macOS in one codebase.
- Q29: no copied code.
- Q14: no Apple fonts, icons or artwork.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Token CSS builds from the TS source.
- [ ] A story shows the colour tokens in light and dark.
- [ ] Accent tokens follow the three-level setting.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g04a-colour-tokens`
- PR title: `G4a: Colour tokens and token pipeline`
- Thread title: `G4a Colour tokens and token pipeline`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
- [hig/10 Figma metrics](../../hig/10-figma-metrics.md)
