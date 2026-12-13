# S56: Watch and TV 2: top shelf

## Goal

Build the tvOS top shelf banner and row. It comes after Lockups because it is built from card lockups.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C7-16 | `glass-top-shelf` | Top shelf | tvOS top shelf banner and row |

- Custom (no native element), no glass, no form association.
- Built from `glass-card-lockup` items; focus and scroll use the G28 TV focus engine.
- System experiences follow P10 (`systemApis`): in-page look-alike.
- No new shared base class (B5). No custom events.

## Out of scope

- Lockups themselves (S55).
- Layered image and TV keyboard (S53).
- Complications and watch faces (S50).

## Depends on

- S55

Components used from earlier tasks: `glass-card-lockup` C9-01 (S55).

## Decisions that apply

- P7: placed after S55 because C7-16 needs C9-01.
- P10: real browser feature where one exists, plus an in-page look-alike.
- Q2: scope is everything in the HIG.
- P6: native events first; custom only if none fits, glass- prefixed.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Banner and row show focus state and scroll with D-pad.
- [ ] Row items are card lockups with no copied lockup code.

## Suggested names

- Branch: `feat/s56-top-shelf`
- PR title: `S56: Watch and TV 2: top shelf`
- Thread title: `S56 Watch and TV 2: top shelf`

## Sources

- [Registry tier 7](../component-registry.md#tier-7-system-experiences-16)
- [Registry build order](../component-registry.md#build-order-d-p7)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
