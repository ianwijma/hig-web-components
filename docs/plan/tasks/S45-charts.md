# S45: Content 2: charts

## Goal

Build themed, accessible, animated charts with the approach the owner confirmed in G29: D3 modules (`d3-scale`, `d3-shape`) for maths, our own Lit + SVG rendering and motion tokens. Tag names per chart type are chosen in this task.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-17 | `glass-chart` (tags per chart type after G29) | Charts / Charting data | Themed accessible animated charts |

- G29 is confirmed (D3 hybrid). Tag names per chart type are still to be chosen here.
- Native element: custom SVG with D3 maths (D: G29).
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

- P12: research existing chart libraries first; closed by G29 (D3 hybrid, own rendering).
- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- Q24: one package; side-effect-free import.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Chart library: confirmed (D: G29, 2026-12-14). Nothing unconfirmed here except the tag names per chart type.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Code follows the G29 decision in docs/decisions.md (D3 maths only, own rendering).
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
