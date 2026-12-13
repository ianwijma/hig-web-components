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