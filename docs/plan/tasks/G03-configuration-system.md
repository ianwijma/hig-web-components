# G3: Configuration system

## Goal

Build one configuration system for the whole library: a global `configure()`, `<glass-config>` areas and per-component overrides. Every setting resolves through one function in one fixed order.

## Scope

- Global `configure({...})`, set once at the top of the app.
- `<glass-config>` wrapper element that sets values for everything inside it (D: P2).
- Per-component overrides through attributes (for example `<glass-button renderer="webgl">`).
- One resolve function with this order (D: P1): component, nearest `<glass-config>`, global, built-in default.
- Two channels:
  - CSS settings (colour scheme, accent, font, text sizing) ride the CSS cascade and custom properties, no JS.
  - Behaviour settings resolve in JS.
- Global-only settings skip the component and area steps and warn in dev builds.
- Live change: changing a global or area value updates mounted components (prototype `Glass.use()` shape).
- Every setting in registry section A2 is defined, with its scope and default.
- Config subscription hook used by `GlassElement` (G2).

## Out of scope

- Using the settings inside real components (each component task does that).
- Glass renderers and levels themselves (G8a, G8b, G9, G10).
- Storybook toolbar for the settings (G20).

## Depends on

- G2

## Decisions that apply

- P1: resolution order component, area, global, default.
- P2: a config area is a `<glass-config>` element.
- P3: default platform is automatic (touch = iOS, mouse = macOS).
- P4: default renderer is CSS.
- P13: accent is a setting on all three levels.
- P15: settings split accepted; icon set is not a setting; glass gets about five levels.
- Principle "browser default, Apple by config": browser behaviour is the default for every setting.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: names and count of `glassLevel` values, and the default. Use the placeholders from A2 only as placeholders.
- Q7: `transparency` and `contrast` settings.
- `webglMaxSurfaces` cap (16) is decided (D: G10-b); it counts only surfaces in view.

## Done when

- [x] Every setting in A2 resolves through one function.
- [x] A test covers component, area, global and default for one setting of each kind (CSS, behaviour, global-only).
- [x] Global-only settings warn in dev builds when set on a component or area.
- [x] Changing a global or area value updates a mounted test element.
- [x] Side-effect-free import (D: Q24).
- [x] Config API documented in the CEM (G22 rules if merged, else JSDoc).

## Notes

- The real-browser tests are in `tests/config` and run with `bun run test:browser` (D: G2-c).
- Unconfirmed values (glass levels and their default, Q7 `transparency` / `contrast`) are marked placeholders at the top of `packages/core/src/config/settings.ts`.
- CSS settings are carried as custom properties (`--glass-color-scheme`, `--glass-accent`, `--glass-font`, `--glass-text-unit`, `--glass-text-scale`). At the built-in default the property is `initial`, so the consumer's `var()` fallback (G4) applies.

## Suggested names

- Branch: `feat/g03-config-system`
- PR title: `G3: Configuration system`
- Thread title: `G3 Configuration system`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
