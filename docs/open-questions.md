# Open questions

Full wording, options and sources for each item: [hig/README.md, section 6](hig/README.md). The `Q` numbers match that table.
Nothing here is decided until the owner confirms it. Confirmed items move to [decisions.md](decisions.md).

The research questions were answered on 2026-12-13 and moved to decisions.md.
The build plan questions P1 to P18 were answered on 2026-12-14 and moved to decisions.md.

## Open

Follow-ups from the answers of 2026-12-13 and 2026-12-14.

| # | Question | Status |
|---|---|---|
| Q6 | Owner thinks WebGL seeing the live page on iPhone may be solvable by other means. Not researched. | later |
| Glass levels | Glass gets about five preset see-through levels, from lightly frosted and not see-through up to clear (P15). How many exactly, what are they called, and how does each look? Needs pictures of the options. | groundwork (glass surface) |
| Chart library | Which existing chart library, if any, meets our animation and display needs (P12)? Research not started. | before the charts component |

## To be confirmed

Prototype questions. The owner asked to skip these for now (2026-12-13). Proposals by the lead; not decisions.
Each must be re-read against the two principles in decisions.md (library, not framework; browser default, Apple by config).

| # | Question | Proposed decision | Reason |
|---|---|---|---|
| Q7 | Reduce Transparency / Increase Contrast | Media query plus manual attribute; Apple-like "frostier" look | Safari lacks the media query |
| Q8 | GPU budget | Cap on WebGL glass surfaces, silent CSS fallback | 16-context cap |
| Glass over glass | WebGL cannot sit between two glass layers | Overlapped surface falls back to CSS | Seen in the iPhone Full app run |
| Q10 | Spring solver | Own small closed-form solver | Formulas verified, needs are small |
| Q11 | Motion tokens | One TS token source generates CSS `linear()`; duration/bounce vocabulary | Matches Apple, one source for CSS and JS |
| Q17 | Icon animation | CSS/WAAPI presets; path morph for a few hero icons | Zero runtime; follow-up per Q16 |
| Q20 | Sheets, gestures, router | JS pointer-driven sheets and swipes; router by events only | Scroll snap cannot be tuned |

From task G2 (base element class), 2026-12-14. Proposals by the lead; not decisions.

| # | Question | Proposed decision | Reason |
|---|---|---|---|
| G2-a | How do components declare their properties? Standard `@property` decorators do not work with our build (Vite 8 does not convert them), although conventions.md says `@property` is fine. | Legacy TypeScript decorators (`experimentalDecorators`), so `@property` works as conventions.md says | Shortest component code; the route Lit recommends for production. Other options: plain `static properties` (what G2 uses now), or an extra Babel step |
| G2-b | How does the core package depend on Lit? | Normal `dependencies`, not bundled | Apps install one package and get one copy of Lit (Q24: no extra work for apps). Other options: peer dependency, or bundle Lit |
| G2-c | Where do the real-browser tests run in CI until G21 builds the test setup? | In the existing `stories` job; G21 moves them into its own runner | No new CI job to maintain for a temporary setup. Other options: own CI job now, or no CI run until G21 |