# G24a: Pilot: surface and Tabler icon

## Goal

Build `glass-surface` and `glass-tabler-icon` end to end on the finished groundwork, and fix the groundwork gaps this shows.

## Scope

It needs all of G1 to G23.

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-01 | `glass-surface` | Materials (Liquid Glass) | The glass layer every glass component uses |
| C0-03 | `glass-tabler-icon` | SF Symbols (Tabler stand-in) | Tabler icon sized to text style |

- G5 made the icon base and wrapper; G24a brings the icon to the definition of done.
- Wrap `<svg>` for the icon; the surface is custom (no native element).
- Fix groundwork gaps found. No component-specific workaround stays in groundwork.

## Out of scope

- `glass-button` and `glass-switch` (G24b).
- Wrappers for React and Vue (G25, G26).
- Other components (S tasks).

## Depends on

- G5, G6, G8b, G11, G13, G15b, G16b, G17, G18, G19, G23
- Also needs every earlier task, G1 to G23, through these.

## Decisions that apply

- P4: default renderer is CSS.
- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- P15: icon set is not a setting; glass gets about five levels.
- Q16: Tabler Icons is the supported set.
- Q30: every glass component supports CSS, SVG and WebGL.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Q8: `webglMaxSurfaces` cap (16).
- Glass over glass: how nested glass behaves.
- Q17: icon animation approach.

## Done when

- [ ] Both components pass the [registry A4](../component-registry.md#a4-definition-of-done-g23) checklist.
- [ ] No component-specific workaround remains in groundwork.
- [ ] Gaps found are fixed in the owning G task code, with a note in the PR.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g24a-pilot-surface-icon`
- PR title: `G24a: Pilot: surface and Tabler icon`
- Thread title: `G24a Pilot: surface and Tabler icon`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Decisions](../../decisions.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
- [hig/13 icon sets](../../hig/13-icon-sets.md)
