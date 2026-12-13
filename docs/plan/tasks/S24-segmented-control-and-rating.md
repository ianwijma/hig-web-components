# S24: Value 2: segmented control and rating

## Goal

Build the segmented control and the star rating, both on native radio inputs.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-03 | `glass-segmented-control` | Segmented controls | Pick one of 2 to 7 segments |
| C2-17 | `glass-rating` | Rating indicators | Star rating, edit or `readonly` |

- Create the Segmented base (B5); S38 extends it for the scope bar (C5-18).
- Both wrap radio inputs and are form-associated (D: Q19).
- Segmented control: glass thumb that drags and morphs between segments.
- Rating: `readonly` stays an attribute (P16).
- Native events only: `input`, `change`. No custom events.
- Used, not built: `glass-surface` (C0-01), `glass-tabler-icon` (C0-03), both from the pilot.

## Out of scope

- Scope bar (S38) and tab view (S35), which reuse the segmented control.
- Slider and stepper (S23).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-01 `glass-surface` (G24a), C0-03 `glass-tabler-icon` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P16: look-only variants stay attributes.
- Q18: wrap the native input.
- Q19: value controls work in a normal HTML form.
- P11: gestures on by default, with keyboard alternatives.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (segmented control): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Segmented control: arrow keys move selection; thumb drag settles on the nearest segment.
- [ ] Rating works with keyboard and as `readonly`.
- [ ] Both submit, reset and restore in a form test.

## Suggested names

- Branch: `feat/s24-segmented-rating`
- PR title: `S24: Value 2: segmented control and rating`
- Thread title: `S24 Value 2: segmented control and rating`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
