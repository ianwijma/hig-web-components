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

## To be confirmed

Prototype questions. The owner asked to skip these for now (2026-12-13). Proposals by the lead; not decisions.
Each must be re-read against the two principles in decisions.md (library, not framework; browser default, Apple by config).

| # | Question | Proposed decision | Reason |
|---|---|---|---|
| Q8 | GPU budget | Cap on WebGL glass surfaces, silent CSS fallback | 16-context cap |
| Glass level by size | Should a large glass surface look frostier than a small one at the same level? G8a did this; G8b levels do not. | A level looks the same at every size; the app picks a thicker level for large surfaces | The owner chose the level values from one picture; a hidden size rule would make a level look different from that picture |
| Glass over glass | WebGL cannot sit between two glass layers | Overlapped surface falls back to CSS | Seen in the iPhone Full app run |
| Q17 | Icon animation | CSS/WAAPI presets; path morph for a few hero icons | Zero runtime; follow-up per Q16 |
| Q20 (router) | Router | Router by events only | Library, not framework. The sheets and gestures part was confirmed on 2026-12-14 (decisions.md). |