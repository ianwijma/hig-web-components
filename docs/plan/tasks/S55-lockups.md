# S55: Lockups

## Goal

Build the lockup base and the card, poster, caption button and monogram lockups with focus lift.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C9-01 | `glass-card-lockup` | Lockups (card) | Focusable card with image and text |
| C9-02 | `glass-poster-lockup` | Lockups (poster) | Tall poster with title below |
| C9-03 | `glass-caption-button` | Lockups (caption button) | Button with caption under it |
| C9-04 | `glass-monogram` | Lockups (monogram) | Person initials or photo, focusable |

- Creates the Lockup base (B5) for C9-01 to C9-04; C9-02 to C9-04 extend C9-01.
- `glass-monogram` also extends the Avatar base (B5, from S03).
- Native: `<a>` / `<button>`. Focus lift uses the G28 TV focus engine; layered image from S53 is used for the card image.
- No glass. No form association. No custom events.

## Out of scope

- Top shelf (S56); layered image and TV keyboard (S53).
- Player controls (S54).

## Depends on

- S53
- S03

Components used from earlier tasks: `glass-layered-image` C9-06 (S53), `glass-avatar` C0-13 (S03).

## Decisions that apply

- Q2: scope is everything in the HIG, TV patterns included.
- P14: variants are separate tags.
- P16: look-only variants stay attributes.
- P6: native events first; custom only if none fits, glass- prefixed.
- Q12: Reduce Motion removes focus lift movement; focus still shows.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] All four lockups lift and highlight on focus through G28 and press as links or buttons.
- [ ] Lockups share one base with no per-component copies.
- [ ] D-pad focus order works in a grid of mixed lockups.

## Suggested names

- Branch: `feat/s55-lockups`
- PR title: `S55: Lockups`
- Thread title: `S55 Lockups`

## Sources

- [Registry tier 9](../component-registry.md#tier-9-tvos-watchos-and-visionos-patterns-9)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
