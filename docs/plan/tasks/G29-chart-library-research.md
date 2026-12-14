# G29: Chart library research

## Goal

Deliver a short comparison of existing chart libraries with a verdict. The owner confirms the pick before any chart component is built.

## Scope

- Compare existing libraries on:
  - animated enter and value changes (motion map)
  - Apple chart look
  - light/dark and accent tokens
  - a11y (audio graphs or data table)
  - custom-element friendliness
  - size
  - licence
- Use one if it fits; build our own only if none does (D: P12).
- Output is a comparison doc, no library code. Unblocks C3-17.

## Out of scope

- Building chart components (S45).
- Choosing tag names per chart type (follow from the confirmed pick).
- Adopting a library without owner confirmation.

## Depends on

- G4b
- G7

## Decisions that apply

- P12: research existing chart libraries first; build our own only if none fits.
- Q28: build our own library, no adoption of existing UI libraries (applies to UI kits, not charts).
- Q29: no straight copying of other people's code.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Chart library: confirmed by the owner on 2026-12-14 (D: G29), the D3 hybrid. Nothing unconfirmed remains.

## Done when

- [x] Comparison covers every criterion above for each candidate.
- [x] A verdict is written as a proposal.
- [x] The owner confirms the pick (recorded in docs/decisions.md by the lead).

## Suggested names

- Branch: `docs/g29-chart-library-research`
- PR title: `G29: Chart library research`
- Thread title: `G29 Chart library research`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A3, motion map](../component-registry.md#a3-motion-map-g7)
- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Decisions](../../decisions.md)
- [Open questions](../../open-questions.md)
- [hig/02 motion](../../hig/02-motion.md)
