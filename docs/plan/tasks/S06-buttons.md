# S06: Buttons

## Goal

Build the icon button, the styled link and the button group that merges buttons into one glass shape. The text button is done in the pilot.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C1-02 | `glass-icon-button` | Buttons (icon only) | Icon-only button, tailored to Tabler |
| C1-03 | `glass-link` | extra | Styled text link |
| C1-04 | `glass-button-group` | Buttons / Toolbars (grouping) | Groups buttons into one glass shape |

- Extends the Button base (B5) made in the pilot for C1-01.
- Native elements: `<button>` (icon button, form-associated for submit/reset), `<a>` (link), `role=group` (group).
- Button group needs `glass-effect-group` C0-02 from S01.
- Native events only (`click`).

## Out of scope

- `glass-button`: done in G24b, used not built.
- `glass-effect-group` (S01).
- Toggle button and chip (S07).

## Depends on

- S01

Components used from earlier tasks: C1-01 `glass-button` base (G24b), C0-03 `glass-tabler-icon` (G24a), C0-02 `glass-effect-group` (S01).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: icon button is a separate tag from button.
- P16: look-only variants stay attributes.
- P18: link is a kept extra.
- Q19: form controls work in a normal HTML form.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.
- Glass over glass: WebGL cannot sit between two glass layers.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Icon button submits and resets a native form.
- [ ] Buttons in a group merge into one glass shape and morph on press.
- [ ] Link keeps native navigation behaviour.

## Suggested names

- Branch: `feat/s06-buttons`
- PR title: `S06: Buttons`
- Thread title: `S06 Buttons`

## Sources

- [Registry tier 1](../component-registry.md#tier-1-core-controls-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
- [hig/03 materials and Liquid Glass](../../hig/03-materials-liquid-glass-web.md)
