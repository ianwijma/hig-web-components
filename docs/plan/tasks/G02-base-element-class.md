# G2: Base element class

## Goal

Build `GlassElement` on Lit, the base class every component extends. It gives lifecycle, reflected attributes, custom states and hooks for config, platform and size.

## Scope

- `GlassElement` on Lit (D: P5).
- Lifecycle and reflected attributes.
- `:state()` custom states.
- Shadow root with `delegatesFocus`.
- Config subscription hook (filled in by G3).
- Platform and size hooks.

## Out of scope

- The config system itself (G3).
- Tokens and size sets (G4a, G4b).
- Form association (G13).
- Press and focus behaviour (G12a).

## Depends on

- G1

## Decisions that apply

- P5: components are built on Lit.
- P3: default platform is automatic (touch = iOS, mouse = macOS).
- P6: native events first; custom only if none fits, `glass-` prefixed.
- P14: variants are separate tags; shared base classes allowed.
- Q23: tag prefix is `glass-`.
- Q24: side-effect-free imports.

## Unconfirmed items it builds on

None.

## Done when

- [ ] An empty test element extends `GlassElement`.
- [ ] Attributes reflect to properties and back.
- [ ] Custom states show in `:state()`.
- [ ] Shadow root uses `delegatesFocus`.
- [ ] Side-effect-free import (D: Q24).

## Notes

- The real-browser tests (`bun run test:browser`) run in the CI `stories` job until G21 builds the test setup and moves them into its own runner (D: G2-c).

## Suggested names

- Branch: `feat/g02-base-element`
- PR title: `G2: Base element class`
- Thread title: `G2 Base element class`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
