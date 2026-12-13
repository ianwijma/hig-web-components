# G4b: Type, spacing, radii and size tokens

## Goal

Extend the token pipeline from G4a with type, spacing, radii and the iOS and macOS size sets. No component may hard-code a value.

## Scope

- Type scale, scalable or fixed (D: Q15).
- Spacing tokens.
- Concentric radii (inner = outer - padding).
- iOS and macOS size sets from hig/10 (D: Q1, P3).
- Density by pointer.

## Out of scope

- Colour tokens and the pipeline itself (G4a).
- The `textSizing`, `textScale` and `controlSize` settings (G3).
- Inter font add-on (G6).
- Icon sizing (G5).

## Depends on

- G4a

## Decisions that apply

- Q1: mimic both iOS and macOS in one codebase.
- P3: default platform is automatic (touch = iOS, mouse = macOS).
- Q15: text is scalable by default; Apple fixed point sizes by config.
- Q14: system font stack by default.
- Q27: sizes come from the Figma kit.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A story shows every token in iOS and macOS, light and dark.
- [ ] A lint or review rule exists that no component hard-codes a value.
- [ ] Type scale switches between scalable and fixed.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g04b-size-tokens`
- PR title: `G4b: Type, spacing, radii and size tokens`
- Thread title: `G4b Type, spacing, radii and size tokens`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [hig/04 typography, icons, licensing](../../hig/04-typography-icons-licensing.md)
- [hig/10 Figma metrics](../../hig/10-figma-metrics.md)
