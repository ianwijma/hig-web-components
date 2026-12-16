# Open questions

Full wording, options and sources for each item: [hig/README.md, section 6](hig/README.md). The `Q` numbers match that table.
Nothing here is decided until the owner confirms it. Confirmed items move to [decisions.md](decisions.md).

The research questions were answered on 2026-12-13 and moved to decisions.md.
The build plan questions P1 to P18 were answered on 2026-12-14 and moved to decisions.md.
Q8 (GPU budget) and glass over glass were answered on 2026-12-14 and moved to decisions.md (G10-b, G10-c).

## Open

Follow-ups from the answers of 2026-12-13 and 2026-12-14.

| # | Question | Status |
|---|---|---|
| Q6 | Owner thinks WebGL seeing the live page on iPhone may be solvable by other means. Not researched. | later |
| G11-f | Auto-pick calls a method too slow above a fixed 20 ms (benchmark) or 28 ms (watchdog) per frame. A 30 Hz or 50 Hz screen can fail WebGL and SVG with nothing wrong. Keep fixed limits, or make them follow the screen's own frame time? | asked 2026-12-16 |
| G11-g | A "too slow" result is kept until the library version or browser changes. Should it expire, and after how long? | asked 2026-12-16 |
| G11-h | A backdrop image WebGL cannot use (for example cross-origin without CORS) or missing material tokens still make the benchmark run on every load. Remember that per page, or leave it? | asked 2026-12-16 |

## To be confirmed

Prototype questions. The owner asked to skip these for now (2026-12-13). Proposals by the lead; not decisions.
Each must be re-read against the two principles in decisions.md (library, not framework; browser default, Apple by config).

| # | Question | Proposed decision | Reason |
|---|---|---|---|
| Glass level by size | Should a large glass surface look frostier than a small one at the same level? G8a did this; G8b levels do not. | A level looks the same at every size; the app picks a thicker level for large surfaces | The owner chose the level values from one picture; a hidden size rule would make a level look different from that picture |
| Q17 | Icon animation | CSS/WAAPI presets; path morph for a few hero icons | Zero runtime; follow-up per Q16 |
