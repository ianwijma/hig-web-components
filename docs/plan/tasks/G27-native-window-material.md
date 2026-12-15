# G27: Native window material helper

## Goal

Ship an optional helper that sets native window vibrancy in Electron and Tauri apps. Apps that do not use it pay nothing.

## Scope

- Optional helper for Electron and Tauri window vibrancy (D: Q9).
- One Electron sample and one Tauri sample.

## Out of scope

- The glass surface and its renderers (G8a, G8b).
- Titlebar insets and window state hooks (G17).
- Fake window chrome (tier 8, S51, S52).
- Special work for Linux Tauri (Q22).

## Depends on

- G8a

## Decisions that apply

- Q9: native window materials are an optional helper for Electron and Tauri.
- Q22: Linux Tauri is just another browser, no special work.
- Q24: one package; tree shaking drops the helper when unused.
- Q2: scope is everything in the HIG, including desktop chrome.

## Unconfirmed items it builds on

None.

## Done when

- [x] Helper sets a window material in one Electron sample.
- [x] Helper sets a window material in one Tauri sample.
- [x] Importing the library without the helper adds no native code.
- [x] Side-effect-free import (D: Q24).
- [x] Public API documented in the CEM (G22 rules if merged, else JSDoc).

## Suggested names

- Branch: `feat/g27-native-window-material`
- PR title: `G27: Native window material helper`
- Thread title: `G27 Native window material helper`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Decisions](../../decisions.md)
- [hig/07 webgl effects](../../hig/07-webgl-effects.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
