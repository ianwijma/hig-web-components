# S53: TV 1: layered image and TV keyboard

## Goal

Build the tvOS layered parallax image and the on-screen keyboard for remote input.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C9-05 | `glass-tv-keyboard` | Virtual keyboards (tvOS) | On-screen keyboard for remote input |
| C9-06 | `glass-layered-image` | Images (tvOS layered) | Parallax image on focus |

- Both use the G28 TV focus engine (D-pad spatial focus, focus lift and parallax).
- `glass-tv-keyboard` is custom (no OS keyboard on TV web) and form-associated (G13, Q19); glass is optional.
- `glass-layered-image` wraps `<img>` layers; tilt follows focus or drag.
- No new shared base class (B5). Native `input` / `change` for the keyboard value; no custom events.

## Out of scope

- Lockups (S55), top shelf (S56).
- Player controls (S54).
- The TV focus engine itself (G28).

## Depends on

- G28
- G25
- G26

Components used from earlier tasks: none from S tasks. Groundwork used: G7, G13.

## Decisions that apply

- Q2: scope is everything in the HIG, TV patterns included.
- Q19: the keyboard works in a normal HTML form.
- Q18: wrap native elements where one exists (`<img>`).
- P6: native events first; custom only if none fits, glass- prefixed.
- Q12: Reduce Motion removes parallax tilt; focus still shows.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels (keyboard, optional glass).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Layered image lifts and tilts on focus with the layers moving at different depths.
- [ ] Keyboard is fully operable with D-pad and select keys and writes its value to a form.
- [ ] Reduce Motion disables parallax.

## Suggested names

- Branch: `feat/s53-layered-image-tv-keyboard`
- PR title: `S53: TV 1: layered image and TV keyboard`
- Thread title: `S53 TV 1: layered image and TV keyboard`

## Sources

- [Registry tier 9](../component-registry.md#tier-9-tvos-watchos-and-visionos-patterns-9)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components and controls](../../hig/05-components-controls.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
