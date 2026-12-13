# G21: Test pattern

## Goal

Run Playwright against every story: visual snapshot matrix, axe, a reduced-motion run and keyboard tests. Failures block merge.

## Scope

- Visual snapshot matrix: iOS and macOS x light and dark x CSS renderer.
- SVG renderer snapshots in Chromium only.
- WebGL renderer checked manually.
- axe accessibility run per story.
- Reduced-motion run.
- Keyboard interaction tests.
- CI job that runs the matrix and blocks merge on failure.

## Out of scope

- Storybook template and toolbar (G20).
- The checklist document (G23).
- Real component tests (S tasks).

## Depends on

- G20

## Decisions that apply

- Q12: Reduce Motion turns movement into a fade; dragging still follows the finger.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.
- Q30: every glass component supports CSS, SVG and WebGL.
- P4: default renderer is CSS.
- Q1: both iOS and macOS size sets.

## Unconfirmed items it builds on

None.

## Done when

- [ ] CI runs the matrix on the test element.
- [ ] Failures block merge.
- [ ] axe, reduced-motion and keyboard tests run on the test element.
- [ ] Snapshot update is one documented command.
- [ ] Side-effect-free import (D: Q24) for any shipped helper code.

## Suggested names

- Branch: `feat/g21-test-pattern`
- PR title: `G21: Test pattern`
- Thread title: `G21 Test pattern`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/11 glass method compatibility](../../hig/11-glass-method-compatibility.md)
- [hig/01 foundations](../../hig/01-foundations.md)
