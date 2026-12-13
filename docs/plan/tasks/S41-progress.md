# S41: Progress

## Goal

Build the progress bar and circle, pull to refresh, and the loading skeleton.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C6-01 | `glass-progress-bar` | Progress indicators (bar) | Linear progress, determinate or not |
| C6-02 | `glass-progress-circle` | Progress indicators (circular) | Circular progress, determinate or not |
| C6-03 | `glass-refresh-control` | Progress indicators (refresh) | Pull to refresh |
| C6-08 | `glass-skeleton` | extra (Loading pattern) | Placeholder while loading |

- Creates the Progress base (B5) for C6-01 and C6-02.
- Wraps native `<progress>` (circle: visually hidden `<progress>` + SVG). Skeleton is `<div aria-busy>`.
- Refresh control is custom (gesture, uses G16 drag tracker); candidate custom event `glass-refresh` (P17), re-checked against native events.
- No form association. No glass.

## Out of scope

- Spinner, badge (S05); gauges (S42); web view (S44).
- Live Activity use of progress (S47).

## Depends on

- S04

Components used from earlier tasks: `glass-spinner` C0-09 (G24b), `glass-scroll-view` C0-07 (S04).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P8: non-HIG extras are shipped and marked "extra" (skeleton).
- P11: pull to refresh on by default with a keyboard alternative.
- P17: `glass-refresh` is a custom event candidate.
- Q12: Reduce Motion becomes a fade, dragging still follows the finger.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q20: pointer-driven gestures (refresh pull).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Bar and circle support determinate and indeterminate, with correct `progressbar` semantics.
- [ ] Refresh follows the finger 1:1 and has a keyboard alternative.
- [ ] `glass-refresh` is justified in the CEM, or dropped if a native event fits.
- [ ] Skeleton sets `aria-busy` and respects Reduce Motion.

## Suggested names

- Branch: `feat/s41-progress`
- PR title: `S41: Progress`
- Thread title: `S41 Progress`

## Sources

- [Registry tier 6](../component-registry.md#tier-6-status-and-feedback-11)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components and controls](../../hig/05-components-controls.md)
