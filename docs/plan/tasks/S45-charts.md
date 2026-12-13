# S45: Content 2: charts

## Goal

Build themed, accessible, animated charts on the library the owner picked in G29. Tags per chart type follow from that pick.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-17 | `glass-chart` (tags per chart type after G29) | Charts / Charting data | Themed accessible animated charts |

- Blocked until the G29 verdict is confirmed by the owner. Do not invent tag names per chart type before the pick is confirmed.
- Native element: blocked on G29 (registry says so).
- Uses tokens (G4), motion map (G7), a11y helpers (G14). Needs accent and light/dark tokens.
- No shared base class (B5) listed. No form association. No custom events listed in A5.

## Out of scope

- The library comparison itself (G29).
- Gauges and activity rings (S42).
- Web view (S44).

## Depends on

- G29
- G25
- G26

Components used from earlier tasks: none from S tasks.

## Decisions that apply

- P12: research existing chart libraries first; use one if it fits, build our own only if none does.
- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- Q24: one package; side-effect-free import.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Chart library: the G29 verdict needs the owner's confirmation before any build starts.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Chart library pick confirmed by the owner is recorded in docs/decisions.md before code starts.
- [ ] Charts draw in and animate value changes per the motion map.
- [ ] Every chart has a data table or audio graph alternative.
- [ ] Light, dark and accent tokens apply.

## Suggested names

- Branch: `feat/s45-charts`
- PR title: `S45: Content 2: charts`
- Thread title: `S45 Content 2: charts`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
