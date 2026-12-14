# G5: Icons

## Goal

Build a shared icon base class and one wrapper tag per icon set, Tabler first. Sets mix freely on one page and unused icons tree-shake out.

## Scope

- Shared icon base class (B5 Icon base).
- One wrapper tag per icon set (D: P15). Tabler first: `glass-tabler-icon` (D: Q16).
- Sets can be mixed freely on one page; no global icon setting.
- Size and stroke matched to text styles.
- RTL flip list.
- Animation presets (symbol effects), per the unconfirmed Q17. Removed from G5 (G5-5).
- Minimal `glass-svg-icon`, the second icon set (G5-6).

## Out of scope

- Building `glass-tabler-icon` end to end (G24a).
- The rest of `glass-svg-icon` for the app's own icons (S02). G5 only has the tag, the base, a slotted `<svg>`, sizing, label and `flip-rtl`.
- Icon buttons (S06).
- Icon animation presets (G5-5, Q17).

## Decisions (owner, 2026-12-14)

- G5-1: an app passes an icon as an imported value (`.icon=${tablerHome}`). A build script generates one ES export per Tabler icon (`scripts/build-icons.ts`). `@tabler/icons` is a dev dependency. No name registry, no runtime fetch.
- G5-2: the icon box is the text style font size times a scale: small 0.8, medium 1 (default), large 1.25.
- G5-3: the default stroke width follows the text weight: 1.5 for regular, 2 for semibold and bold.
- G5-4: a curated RTL list in code flips by default; the `flip-rtl` attribute overrides it per icon.
- G5-5: no animation presets in G5. They wait for Q17.
- G5-6: a minimal `glass-svg-icon` is built here to prove a page can mix two sets. This moves part of S02 into G5.

## Depends on

- G4b

## Decisions that apply

- Q16: no own icon set; Tabler Icons (MIT) is the supported set.
- P15: icon set is not a setting; each set has its own wrapper tag.
- P14: variants are separate tags; shared base classes allowed.
- Q24: tree shaking drops unused icons.
- Q14: no Apple icons or artwork.

## Unconfirmed items it builds on

None. Q17 (icon animation) is not part of G5 (G5-5).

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
