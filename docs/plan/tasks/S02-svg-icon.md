# S02: Icons: SVG icon

## Goal

Build `glass-svg-icon` for the app's own SVG icons, with the same sizing rules as the Tabler icon.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-04 | `glass-svg-icon` | extra | App's own SVG icon, same sizing rules |

- Extends the Icon base (B5), shared with C0-03 `glass-tabler-icon`.
- Wraps `<svg>`. Not form-associated.
- Icon set is not a setting: each set gets its own wrapper (D: P15).
- No custom events.

## Moved into G5 (G5-6)

G5 builds a minimal `glass-svg-icon`: the tag, the class on the icon base, the app's `<svg>` in the default slot, sizing by `text-style` and `scale`, `label` and `flip-rtl` (default no flip). Marked "extra" in its JSDoc.

Stays in S02: everything else listed here, such as safe inline SVG markup, the full definition of done (A4), CEM docs, the "extra" mark in docs, and any source other than a slotted `<svg>`.

## Out of scope

- `glass-tabler-icon`: done in G24a, used not built.
- Own icon set or animated icons (follow-up, D: Q16).
- Symbol effects beyond what the Icon base already offers.

## Depends on

- G25
- G26

Components used from earlier tasks: C0-03 `glass-tabler-icon` Icon base (G24a).

## Decisions that apply

- P5: components are built on Lit.
- P14: variants are separate tags.
- P15: icon set is not a setting; each set gets its own wrapper.
- P18: kept as an extra, marked "extra".
- Q16: no own icon set in the first release.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q17: icon animation (CSS/WAAPI presets, path morph for a few icons).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Sizes follow the same text-style rules as `glass-tabler-icon`.
- [ ] Accepts inline SVG markup safely (no script execution).
- [ ] Marked "extra" in docs and CEM.

## Suggested names

- Branch: `feat/s02-svg-icon`
- PR title: `S02: Icons: SVG icon`
- Thread title: `S02 Icons: SVG icon`

## Sources

- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/04 typography, icons, licensing](../../hig/04-typography-icons-licensing.md)
- [hig/13 icon sets](../../hig/13-icon-sets.md)
