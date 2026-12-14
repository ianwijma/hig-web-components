# G14: Accessibility helpers

## Goal

Build the shared accessibility helpers: a live-region announcer, ARIA across shadow roots, label wiring and detection of user preference modes.

## Scope

- Live-region announcer.
- ARIA across shadow roots (internals reflection).
- Label wiring.
- Detection of reduced transparency, more contrast, forced colours and reduced motion.
- Hooks into the `transparency`, `contrast` and `motion` settings from G3.

## Out of scope

- Form association (G13).
- Applying the modes to glass (G8b).
- The Playwright axe pattern (G21).
- Per-component keyboard and screen reader work.

## Depends on

- G2
- G3

## Decisions that apply

- Q12: Reduce Motion follows Apple's rule.
- P1: settings resolve component, area, global, default.
- P6: native events first.
- Principle "browser default, Apple by config".

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: `transparency` and `contrast` settings.

## Done when

- [x] Helpers are unit-tested.
- [x] Axe is clean on the test elements.
- [x] The four preference modes are detected and react to changes.
- [x] Side-effect-free import (D: Q24).

## Notes

- The real-browser tests are in `tests/a11y` and run with `bun run test:browser` (or `bun test tests/a11y`).
- The helpers are in `packages/core/src/a11y/`: `preferences.ts`, `announce.ts`, `aria.ts`, `label.ts`. Nothing runs at import; the DOM is touched on the first call.
- Q7 placeholders: `transparency` `reduced`/`full`/`auto` and `contrast` `more`/`auto` map to `reducedTransparency` and `moreContrast`. `auto` reads the media query (Safari lacks `prefers-reduced-transparency`, so `auto` is false there). Both settings are global-only in G3. Marked `// UNCONFIRMED (Q7)` in `preferences.ts`.
- The live regions sit in `document.body`. A modal dialog layer (G15b) may make them inert and need its own region.
- Element reflection only reaches the same tree or a shadow-including ancestor tree (inner control to light DOM label works; the reverse does not).

## Suggested names

- Branch: `feat/g14-a11y-helpers`
- PR title: `G14: Accessibility helpers`
- Thread title: `G14 Accessibility helpers`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/01 foundations](../../hig/01-foundations.md)
- [hig/03 materials, Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
