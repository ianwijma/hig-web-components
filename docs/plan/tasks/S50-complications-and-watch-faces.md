# S50: Watch and TV 1: complications and watch faces

## Goal

Build watchOS complications in all families and a watch face with complication slots.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C7-14 | `glass-complication` | Complications | Circular, corner, rectangular, inline |
| C7-15 | `glass-watch-face` | Watch faces | Face with complication slots |

- Both are custom (no native element), no glass, no form association.
- Complication family (circular, corner, rectangular, inline) is an attribute (P16), not separate tags.
- Uses `glass-gauge` for gauge complications and `glass-text` for labels.
- System experiences follow P10 (`systemApis`): in-page look-alike.
- No new shared base class (B5). No custom events.

## Out of scope

- Gauges themselves (S42).
- Activity rings use in other places (S42).
- Top shelf and TV patterns (S53 to S56).

## Depends on

- S42
- S03

Components used from earlier tasks: `glass-gauge` C6-04 (S42), `glass-text` C0-05 (S03).

## Decisions that apply

- P10: real browser feature where one exists, plus an in-page look-alike.
- P16: widget or complication family stays an attribute.
- P6: native events first; custom only if none fits, glass- prefixed.
- Q2: scope is everything in the HIG, watch patterns included.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Complication renders all four families with live value changes.
- [ ] Watch face places complications in its slots.
- [ ] Complications expose their value as text to screen readers.

## Suggested names

- Branch: `feat/s50-complications-watch-faces`
- PR title: `S50: Watch and TV 1: complications and watch faces`
- Thread title: `S50 Watch and TV 1: complications and watch faces`

## Sources

- [Registry tier 7](../component-registry.md#tier-7-system-experiences-16)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components and controls](../../hig/05-components-controls.md)
- [hig/10 Figma metrics](../../hig/10-figma-metrics.md)
