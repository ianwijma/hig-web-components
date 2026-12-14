# S01: Glass: effect group

## Goal

Build `glass-effect-group`, which merges and morphs nearby glass shapes into one.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-02 | `glass-effect-group` | Materials (glass container) | Merges and morphs nearby glass shapes |

- Custom element, no native element to wrap (registry Native: custom). Not form-associated.
- Works on top of `glass-surface` (C0-01), used not built.
- No custom events (A5: none for this group).

## Out of scope

- `glass-surface` and `glass-tabler-icon`: done in G24a, used not built.
- Button group that uses this element (S06).
- Toolbar groups (tier 5).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a).

## Decisions that apply

- P4: default renderer is CSS.
- P5: components are built on Lit.
- P6: native events first; custom only if none fits, glass- prefixed.
- P7: build order follows dependencies.
- Q30: every glass component supports CSS, SVG and WebGL.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Decided, not open: Q8 cap counts only in-view surfaces (D: G10-b); glass over glass keeps both surfaces on WebGL (D: G10-c).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Two or more nearby surfaces merge into one shape and split again with a morph.
- [ ] Works in the CSS renderer, and in SVG and WebGL where available.
- [ ] Children keep their own state while the group merges.

## Suggested names

- Branch: `feat/s01-effect-group`
- PR title: `S01: Glass: effect group`
- Thread title: `S01 Glass: effect group`

## Sources

- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/03 materials and Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
- [hig/09 glass renderer architecture](../../hig/09-glass-renderer-architecture.md)
