# S14: Lists 2: swipe actions and form row

## Goal

Build swipe actions on list rows and the form row (label, control, help text).

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-04 | `glass-swipe-actions` | Lists (swipe actions) | Leading and trailing swipe buttons |
| C3-18 | `glass-form-row` | extra | Label left, control right, help text |

- Extends the Row base (B5) made in S13 for C3-18.
- Native: custom gesture (swipe actions, built on G16a), `<label>` (form row). Not form-associated itself.
- Custom event candidate: `glass-swipe-action` (D: P17). Re-check against native events first.
- Swipe has a keyboard alternative (D: P11).

## Out of scope

- List, section and row (S13).
- Collection reorder (S15).
- Value controls placed inside the form row (S07, S08).

## Depends on

- S13

Components used from earlier tasks: C3-03 `glass-list-row` Row base (S13), C1-01 `glass-button` (G24b).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: touch gestures on by default, with keyboard alternatives.
- P17: `glass-swipe-action` is a candidate custom event.
- P18: form row is a kept extra.
- Q12: Reduce Motion becomes a fade, dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven sheets and swipes.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Swipe follows the finger 1:1 and snaps open or closed with velocity.
- [ ] The same actions are reachable by keyboard.
- [ ] Form row links label, control and help text for assistive tech, with a validation state.
- [ ] Swipe event decision recorded in the CEM.

## Suggested names

- Branch: `feat/s14-swipe-actions-and-form-row`
- PR title: `S14: Lists 2: swipe actions and form row`
- Thread title: `S14 Lists 2: swipe actions and form row`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/06 components: navigation and patterns](../../hig/06-components-navigation-patterns.md)
- [hig/02 motion](../../hig/02-motion.md)
