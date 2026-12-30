# Definition of done (G23)

Working copy of [registry A4](plan/component-registry.md#a4-definition-of-done-g23). Every component PR ticks all 15 items. Copy the list into the PR. If an item does not apply, write "n/a" and the reason.

Changing an item is an owner decision. Change A4 first, then this file.

## Where checks run

| Name | What | Command or place |
|---|---|---|
| G20 | Storybook stories (conventions section 10) | `<name>.stories.ts`; `bun run storybook` |
| G21 | Playwright matrix: axe, snapshots, reduced motion, keyboard (conventions section 17) | CI job `Browser tests (Playwright)`, Firefox and WebKit snapshots in the nightly run; `bun run test:visual` |
| G22 | Manifest check (conventions section 11) | `bun run manifest:check`, CI job `check` |
| Conventions | Folder, tag, events, tokens, side effects (conventions section 7) | `bun run lint:conventions`, CI job `check` |
| By hand | No automated check today | You check it and say so in the PR |

CI also runs `bun run test:unit`, `bun run test:browser` and `bun run typecheck`. They test the shared code, not each component.

## Checklist

- [ ] Tag `glass-*`, one tag per variant (D: P14), folder and names per G1; side-effect-free import
  - Checked by: Conventions (`layout/*`, `tag/*`, `side-effects/*`) and G22 (`manifest/tag-*`, `manifest/registers-on-import`). One tag per variant: by hand.
- [ ] Uses tokens only; iOS and macOS sizes (or "n/a" with reason)
  - Checked by: Conventions (`no-hard-coded-values/*`). Sizes: G20 `Sizes` story, G21 snapshots in ios and macos.
- [ ] Light and dark; every glass level; Reduce Transparency and Increase Contrast
  - Checked by: light and dark by G21 snapshots. Every glass level, Reduce Transparency and Increase Contrast: by hand (G20 toolbar `glassLevel`, browser or OS setting).
- [ ] If glass: works in all three renderers (D: Q30) and live switching keeps state
  - Checked by: css and svg by G21 snapshots (svg in Chromium only). webgl and live switching: by hand (conventions section 17, "WebGL: manual check"). Record the result in the PR.
- [ ] Honours every relevant G3 setting at all four resolution steps
  - Checked by: by hand. G20 toolbar sets the global step only.
- [ ] Motion map declared; Reduce Motion behaviour checked
  - Checked by: Reduce Motion by G21 `reduced-motion.spec.ts`. Motion map declared: by hand.
- [ ] Events: native events only, or each custom `glass-*` event justified in the CEM (D: P6)
  - Checked by: Conventions (`event/*`, `event-list/*`) and G22 (`manifest/event-*`).
- [ ] Keyboard and screen reader per named APG pattern; axe clean
  - Checked by: axe by G21 (every story, every cell). Focus order and visible focus by G21 `keyboard.spec.ts`. APG pattern and screen reader: by hand.
- [ ] Value control: form-associated, reset, restore, validity (D: Q19)
  - Checked by: by hand. The shared mixin has tests (`tests/form`); a new component still needs its own check.
- [ ] Wraps the native element where one exists (D: Q18), or records why not
  - Checked by: by hand.
- [ ] RTL checked
  - Checked by: by hand. No `dir` toolbar item or test yet. Conventions `css/physical-property` catches physical CSS only.
- [ ] Stories per G20; visual snapshots per G21
  - Checked by: stories exist per G20 (`Default`, `States`, `Sizes`): by hand, no script checks it. Visual snapshots: G21 (every story; update with `bun run test:visual:update`).
- [ ] Full CEM docs incl. base class; React and Vue wrappers regenerate cleanly
  - Checked by: CEM docs by G22 (`manifest/no-description`, `manifest/no-base-class`). Vue wrappers regenerate cleanly: `bun run wrappers --only vue` (generated, not committed; build, typecheck and `tests/vue` generate them first). React wrappers: by hand until G25 (the React package is an empty stub).
- [ ] No copied code (D: Q29); no Apple fonts, icons or artwork (D: Q14, Q16)
  - Checked by: by hand.
- [ ] Tracker: set the task status by editing the `"status"` value of the task's line in the inlined JSON in [tracker/index.html](plan/tracker/index.html), as described in [tracker/README.md](plan/tracker/README.md): "progress" at start, "review" when the pull request is open, "done" after the merge. The edit travels in the task's own pull request.
  - Checked by: by hand.

## By hand, in short

| Item | What you check yourself |
|---|---|
| 1 | One tag per variant |
| 3 | Glass levels, Reduce Transparency, Increase Contrast |
| 4 | webgl renderer, live switching |
| 5 | G3 settings at four steps |
| 6 | Motion map declared |
| 8 | APG pattern, screen reader |
| 9 | Form association, reset, restore, validity |
| 10 | Native element wrapped |
| 11 | RTL |
| 12 | Stories exist per G20 (`Default`, `States`, `Sizes`) |
| 13 | Wrappers regenerate cleanly, until G25 / G26 |
| 14 | No copied code, no Apple assets |
| 15 | Tracker status |
