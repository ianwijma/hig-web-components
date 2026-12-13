# S18: Boxes

## Goal

Build the box, disclosure group, disclosure button, accordion and card.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-10 | `glass-box` | Boxes | Titled group with background |
| C3-11 | `glass-disclosure-group` | Disclosure controls (triangle) | Show or hide content with a triangle |
| C3-12 | `glass-disclosure-button` | Disclosure controls (button) | Chevron button that reveals nearby content |
| C3-13 | `glass-accordion` | extra | Group of disclosure groups, one open |
| C3-14 | `glass-card` | extra | Rounded content container |

- Creates the Disclosure base (B5, C3-11, C3-12, C3-13).
- Native: `<fieldset>` / `<section>`, `<details>`, `<details>` or `<button aria-expanded>`, `<details name>`, `<article>`.
- None form-associated. Native event: `toggle` (from `<details>`). No custom events.

## Out of scope

- Disclosure glyphs (S05, used not built).
- Outline view and tree that expand rows (S16, S17).
- Widgets and other card-like system experiences (tier 7).

## Depends on

- S05

Components used from earlier tasks: C0-11 `glass-disclosure-triangle` and C0-12 `glass-disclosure-chevron` (S05).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: group and button are separate tags.
- P18: accordion and card are kept extras.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Disclosure animates height and respects Reduce Motion.
- [ ] Accordion keeps one panel open through `<details name>`.
- [ ] Card press state works for card links.
- [ ] Extras are marked "extra" in docs and CEM.

## Suggested names

- Branch: `feat/s18-boxes`
- PR title: `S18: Boxes`
- Thread title: `S18 Boxes`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
