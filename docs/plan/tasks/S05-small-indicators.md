# S05: Small indicators

## Goal

Build the badge, and the disclosure triangle and chevron glyphs.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-10 | `glass-badge` | extra (SwiftUI badge) | Count or dot on icons, tabs, rows |
| C0-11 | `glass-disclosure-triangle` | Disclosure controls (triangle glyph) | Triangle that rotates open |
| C0-12 | `glass-disclosure-chevron` | Disclosure controls (button glyph) | Chevron that flips up and down |

- Creates the Disclosure glyph base (B5) shared by C0-11 and C0-12.
- Native elements: custom (glyphs), `<span>` (badge). None form-associated.
- No custom events.
- C0-09 `glass-spinner` is in this group in the registry but is built in pilot G24b (D: P7, the button needs it).

## Out of scope

- Spinner (G24b).
- Progress bar and circle (tier 6).
- Disclosure group and button that use the glyphs (S18).
- Tab bar items that carry badges (tier 5).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-03 `glass-tabler-icon` (G24a).

## Decisions that apply

- P5: components are built on Lit.
- P8: extras are shipped and marked "extra".
- P14: variants are separate tags.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q10: spring solver.
- Q11: motion tokens.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Badge pops on change and is announced to screen readers.
- [ ] Glyphs flip and rotate with state and mirror in RTL.

## Suggested names

- Branch: `feat/s05-small-indicators`
- PR title: `S05: Small indicators`
- Thread title: `S05 Small indicators`

## Sources

- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
- [hig/02 motion](../../hig/02-motion.md)
