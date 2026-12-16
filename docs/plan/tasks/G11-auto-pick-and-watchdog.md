# G11: Auto-pick helper and watchdog

## Goal

Build an optional helper that runs a small benchmark, caches the result and suggests a glass method. A watchdog steps down one method when frames drop, never up.

## Scope

- Optional helper: small bench, cached result, suggests a method. Core loads it with a dynamic import, as a separate chunk, only when `autoPick` is on (D: G11-a).
- The bench draws on the page's own `renderer: auto` surfaces (D: G11-c).
- Order WebGL, then SVG, then CSS.
- `autoPick` setting (global only, default off). `configure({ autoPick: true })` alone switches it on; false or `resetConfig()` puts `auto` back on CSS.
- Watchdog steps down one method, never up, and only changes `auto` surfaces (D: G11-b).
- Per-surface coverage check (hig/12 iPhone run), all or nothing, reported as `covered` and `total` (D: G11-d).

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
- G11-a: `configure({ autoPick: true })` alone switches it on; core loads the helper chunk itself.
- G11-b: the watchdog steps down only `auto` surfaces.
- G11-c: the bench draws on the page's own `auto` surfaces; a flash of about 1 second on the first visit is accepted.
- G11-d: the coverage check is all or nothing, and the result reports how many surfaces are covered.

## Unconfirmed items it builds on

None. The helper's choices are decided (G11-a to G11-d).

## Done when

- [x] The helper returns a method and caches it.
- [x] A second load skips the bench.
- [x] The watchdog steps down one method when frames drop.
- [x] The watchdog never steps up.
- [x] Side-effect-free import (D: Q24). The helper is its own chunk; the main bundle only holds a small loader that runs after a config change.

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
