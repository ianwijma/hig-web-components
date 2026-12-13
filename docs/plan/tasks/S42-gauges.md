# S42: Gauges

## Goal

Build the circular and linear gauges, the macOS level indicator and the activity rings.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C6-04 | `glass-gauge` | Gauges (circular) | Value in a range on a ring |
| C6-05 | `glass-linear-gauge` | Gauges (linear) | Value in a range on a line |
| C6-06 | `glass-level-indicator` | Gauges (level indicator) | Capacity, discrete, relevance levels |
| C6-07 | `glass-activity-rings` | Activity rings | Move, exercise, stand rings |

- Creates the Gauge base (B5) for C6-04, C6-05, C6-06.
- Wraps native `<meter>`; activity rings are custom SVG (no native element).
- Level indicator is form-associated only when editable (G13, Q19).
- No glass. No custom events (native `input` / `change` for the editable level indicator).

## Out of scope

- Progress bar and circle (S41).
- Watch complications that embed gauges (S50).
- Slider and stepper (S23).

## Depends on

- G25
- G26

Components used from earlier tasks: none from S tasks. Groundwork used: G4, G7, G13.

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- P16: look-only variants stay attributes.
- Q18: wrap the native `<meter>`.
- Q19: editable level indicator works in a normal form.
- Q12: Reduce Motion becomes a fade; ring draw becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Gauge and linear gauge share one base and read `min`, `max`, `low`, `high`, `optimum` like `<meter>`.
- [ ] Level indicator covers capacity, discrete and relevance, and is form-associated when editable.
- [ ] Activity rings animate the ring draw and expose values to screen readers.

## Suggested names

- Branch: `feat/s42-gauges`
- PR title: `S42: Gauges`
- Thread title: `S42 Gauges`

## Sources

- [Registry tier 6](../component-registry.md#tier-6-status-and-feedback-11)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components and controls](../../hig/05-components-controls.md)
