# G11: Auto-pick helper and watchdog

## Goal

Build an optional helper that runs a small benchmark, caches the result and suggests a glass method. A watchdog steps down one method when frames drop, never up.

## Scope

- Optional helper: small bench, cached result, suggests a method.
- Order WebGL, then SVG, then CSS.
- `autoPick` setting (global only, default off).
- Watchdog steps down one method, never up.
- Per-surface coverage check (hig/12 iPhone run).

## Out of scope

- The renderers themselves (G8a, G9, G10).
- Making auto-pick the default (the default stays CSS, P4).

## Depends on

- G8a
- G9
- G10

## Decisions that apply

- Auto-pick: optional helper, order WebGL > SVG > CSS.
- P4: default glass render mode is CSS.
- Q30: the app developer picks the mode; the library imposes no policy.
- Q24: tree shaking drops the helper when unused.

## Unconfirmed items it builds on

None.

## Done when

- [ ] The helper returns a method and caches it.
- [ ] A second load skips the bench.
- [ ] The watchdog steps down one method when frames drop.
- [ ] The watchdog never steps up.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g11-auto-pick`
- PR title: `G11: Auto-pick helper and watchdog`
- Thread title: `G11 Auto-pick helper and watchdog`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
- [hig/11 glass method compatibility](../../hig/11-glass-method-compatibility.md)
- [hig/12 benchmark results](../../hig/12-benchmark-results.md)
