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
- Components use `GlassLabelController` (wires on connect, unwires on disconnect, re-wires when the control changes), so a moved host keeps its name. `wireLabel` is the low-level function behind it.
- The first message of a new live region (also a re-created one) is set after 150 ms, so screen readers have the region in the accessibility tree. Later messages use the next task.
- `wireLabel` uses one shared `MutationObserver` per root. It only reacts to `id`/`for` attributes and added or removed labels and elements with an `id`, and it reads the labels of the root once per flush for all wired hosts.
- `wireLabel` follows the native name precedence (host `aria-labelledby`, then `aria-label`, then label elements; only the winner is applied) and never clobbers the control's own ARIA: it saves the attribute string (`aria-label`, `aria-labelledby`, `aria-describedby`) when it first takes a property, tracks own changes while its value is applied (the new own value is restored), suppresses the control's own `aria-labelledby` while a host `aria-label` applies, and restores the saved attribute when it lets go or unwires.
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
