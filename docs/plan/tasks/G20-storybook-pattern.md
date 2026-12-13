# G20: Storybook pattern

## Goal

Set one story template and one global toolbar so every component is shown and checked the same way, with docs generated from the CEM.

## Scope

- Story template per component: default, states, sizes.
- Global toolbar: platform, colour scheme, renderer, glass level, accent, motion, text sizing.
- Toolbar switches all globals live, through the G3 settings.
- Docs page generated from the CEM.

## Out of scope

- Playwright matrix and axe runs (G21).
- The CEM analyzer and JSDoc rules (G22).
- The checklist itself (G23).
- Real component stories (S tasks).

## Depends on

- G1
- G3

## Decisions that apply

- P1: setting resolution order component, area, global, default.
- P3: default platform is automatic (touch = iOS, mouse = macOS).
- P4: default renderer is CSS.
- P13: accent is a setting on all three levels.
- P15: glass gets about five levels; icon set is not a setting.
- Q1: platform attribute switches iOS and macOS size sets.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: the toolbar lists them; use the levels G8b ships, placeholders only until then.

## Done when

- [ ] Template used by a test element.
- [ ] Toolbar switches all globals live.
- [ ] Docs page renders from the CEM for the test element.
- [ ] Side-effect-free import (D: Q24) for any shipped helper code.

## Suggested names

- Branch: `feat/g20-storybook-pattern`
- PR title: `G20: Storybook pattern`
- Thread title: `G20 Storybook pattern`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
