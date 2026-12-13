# G5: Icons

## Goal

Build a shared icon base class and one wrapper tag per icon set, Tabler first. Sets mix freely on one page and unused icons tree-shake out.

## Scope

- Shared icon base class (B5 Icon base).
- One wrapper tag per icon set (D: P15). Tabler first: `glass-tabler-icon` (D: Q16).
- Sets can be mixed freely on one page; no global icon setting.
- Size and stroke matched to text styles.
- RTL flip list.
- Animation presets (symbol effects), per the unconfirmed Q17.

## Out of scope

- Building `glass-tabler-icon` end to end (G24a).
- `glass-svg-icon` for the app's own icons (S02).
- Icon buttons (S06).

## Depends on

- G4b

## Decisions that apply

- Q16: no own icon set; Tabler Icons (MIT) is the supported set.
- P15: icon set is not a setting; each set has its own wrapper tag.
- P14: variants are separate tags; shared base classes allowed.
- Q24: tree shaking drops unused icons.
- Q14: no Apple icons or artwork.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q17: animation presets for icons (symbol effects).

## Done when

- [ ] Tabler icons render at every text style.
- [ ] A page mixes two icon sets.
- [ ] Unused icons drop out of a test bundle.
- [ ] RTL flip list works in a test.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g05-icons`
- PR title: `G5: Icons`
- Thread title: `G5 Icons`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/04 typography, icons, licensing](../../hig/04-typography-icons-licensing.md)
- [hig/13 icon sets](../../hig/13-icon-sets.md)
