# G17: Layout and environment

## Goal

Give components one place to read their layout and window environment: size class, insets, text direction, window state. Components never measure these themselves.

## Scope

- Size class `compact` / `regular` derived from container queries.
- Safe-area insets.
- Logical properties for RTL.
- Window active / inactive state.
- Titlebar insets for Electron and Tauri.
- Fullscreen and visibility hooks.

## Out of scope

- Density and size sets by pointer (G4b).
- Text direction helpers from `dir` / `lang` (G19).
- Native window material (G27).
- Adaptive presentation of popovers and sheets (G15a, G15b).

## Depends on

- G3
- G4b

## Decisions that apply

- P1: setting resolution order component, area, global, default.
- P3: default platform is automatic (touch = iOS, mouse = macOS).
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- Q9: native window helpers are optional for Electron and Tauri.
- Q22: Linux Tauri is just another browser.
- G17-1: horizontal size class: a container narrower than 640px is `compact`, 640px and wider is `regular`.
- G17-2: a vertical size class too: a container lower than 480px is `compact`, 480px and higher is `regular`.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A test shell switches size class by container width.
- [ ] The test shell reads safe-area and titlebar insets.
- [ ] Window active / inactive, fullscreen and visibility hooks fire in a test.
- [ ] RTL layout verified with logical properties.
- [ ] Side-effect-free import (D: Q24).
- [ ] Public API documented in the CEM (G22 rules if merged, else JSDoc).

## Known gaps

- The tests run in the Playwright Chromium, WebKit and Firefox builds (CI `stories` job), not in the Safari 26.2 and Firefox 147 releases.
- Verify there in G21/G23: the `transitionrun` signal on a custom property, the first-render signal of the sentinel (`animationstart`), and `env()` substitution inside custom properties (`insets.ts`).

## Suggested names

- Branch: `feat/g17-layout-environment`
- PR title: `G17: Layout and environment`
- Thread title: `G17 Layout and environment`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Decisions](../../decisions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
