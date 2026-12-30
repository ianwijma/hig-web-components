# Open questions

New open questions and known limits go in `open-questions/<task>.md`, one file per task, so pull requests do not conflict (see [AGENTS.md](../AGENTS.md)). Search that folder too.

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
| S09-known-1 | Known limit (S09): with the WebGL renderer, the iOS popover shape (the pill with the 56 x 13 arrow) draws a faint ghost outline beside its side arrows (`start` and `end`) in the `components-popover--placements` and `components-popover-tip--placements` stories, and the picture changes from run to run. A renderer defect, to be fixed on its own. Until then `tests/visual/stories.spec.ts` takes no iOS WebGL picture of the popover stories (the macOS shape is checked, and the iOS CSS and SVG pictures are). | open, fix in the glass renderer |
| S10-known-1 | Known limit (S10): Firefox right-to-left top and bottom popovers (the menu, and every popover with `placement` `top` or `bottom`) are right-aligned to the anchor, not centred on it, because of a Firefox bug with `anchor-center` and `position-area` in right-to-left text. A popover with an arrow keeps the arrow tip on the anchor centre. The workaround is the `@supports (-moz-appearance: none)` rule in `overlay/popover.ts`; `tests/overlay/popover-browser.test.ts` fails in Firefox if it stops working. | open, remove the rule when Firefox fixes the bug |
| S14-open-1 | S14: should a trackpad support full swipe? Today wheel input (trackpad or mouse) only reveals or closes the swipe actions (decisions S14-h3), because wheel events cannot separate momentum from finger travel. Doing a full swipe from a trackpad safely needs real trackpad traces (macOS Safari, Chrome and Firefox). | open, needs real traces |
| S14-open-2 | S14: in a form row, what the user types or picks in a native control (`input`, `select`, `textarea`) keeps the label colour. A list row shows its trailing value in the secondary label colour. Should a form row do the same for native controls? | open, decide with the owner |
| S36-open-1 | S36: should the split view divider have a keyboard way to reset the pane to its default width? Double-click and double-tap reset it for pointers; the keys can already resize with the arrows, Home and End. The APG window splitter suggests Enter for collapse and restore. Nothing is built for it. | open, decide with the owner |
| S21-open-1 | S21: should the bottom share sheet of `glass-activity-view` have detents, a grabber and a drag to dismiss, like Apple's? It is as high as its content now, and closes by the button, Esc or a tap outside (decision S21-l). | open, decide with the owner |
| S21-open-2 | S21: the sizes of the activity view and the width of the bottom action sheet are provisional. The kit page "Activity Views" was never measured. | open, measure the kit |
| S22-open-1 | S22: should a key, such as F6, move the focus between the page and an open panel? Today only Tab does, in document order, so a panel far from its opener in the document takes many Tab presses to reach again. Opening it moves the focus in, and Esc closes it. | open, decide with the owner |
| S22-open-2 | S22: the iOS sizes, the default width, the minimum size and the inactive shadow of a panel are provisional: the kit has no numbers (S22-g). | open, decide with the owner |
| S22-known-1 | Known limit (S22, accepted by the owner in S22-d): moving and resizing a panel have no way with single clicks besides the reset by two clicks, so they do not meet WCAG 2.5.7 (dragging movements). The arrow keys do both. | accepted |
| S22-known-2 | Known limit (S22, follows from the owner's choice in S22-f): white text on a HUD panel with the default glass level has about 3.6:1 over a white page, below 4.5:1. An app sets `glass-level="thick"` there. | accepted |
| S16-known-1 | Known limit (S16): on a coarse pointer the touch target of the outline disclosure toggle is capped at the row height (macOS rows are 20 to 28 high; an iOS row is 44), so it does not take taps from neighbouring rows. The sort button is not affected: the header is 44 high on a coarse pointer (S16-j). | open, decide with the owner |
| S16-known-3 | Known limit (S16, follows from S16-k): on a coarse pointer the resize handle sits above the sort button. A middle column of about 44 px or less, and a last column of about 66 px or less, has no sort touch target left; sorting still works by keyboard and screen reader. An end-aligned header label ends about 6 px (iOS) or 14 px (macOS) before its numbers in a column that is not the last, and about 28 px (iOS) or 36 px (macOS) before them in the last column, where it stops at the handle (S16-l); a narrow last column cuts such a label. | open, decide with the owner |
| S16-known-2 | Known limit (S16): a very long table has no off-screen skipping. `content-visibility: auto` does nothing on table rows and was removed; the table has no virtualisation. | open, decide with the owner |
| S20-open-1 | S20: on iPhone the page behind a sheet shrinks a little and gets rounded top corners while the sheet is up. Should the sheets do this to the page behind them? Nothing is built for it; it would need a hook on the app's page, not only on the sheet. | open, decide with the owner |
| S20-known-1 | Known limit (S20): no real screen reader run was done for `glass-page-sheet`, `glass-form-sheet` and `glass-full-screen-cover`. Role, name, modal state and focus were checked through the accessibility tree only. | open, needs a run by hand |
| S17-known-1 | Known limit (S17): on a coarse pointer the resize handle of a column of `glass-column-view` is 28 px wide, not 44, because it runs along the whole column beside the chevrons (S17-h). The triangle of a `glass-tree-item` is capped at the row height, like the outline view (S16-known-1). In a `multiple` column view several items cannot be selected by touch alone (S17-m). | open, decide with the owner |
| S27-open-1 | S27: the sizes of the wheel pickers are provisional and not confirmed by the owner (S27-l): row, angle, width and band radius. | open, measure a real iOS wheel, then decide with the owner |
| S27-known-3 | Known limit (S27): a row of a wheel is 32 px high on a touch screen, not the 44 of the default hit target, and rows further from the middle are lower, because they turn away. 32 is the height our research gives for Apple's own wheel ("about 32 to 34 pt", hig/05 section 2.4, marked unverified there; the kit has no wheel). Rows of 44 would make a wheel of about 300 px instead of 216. The whole wheel can be dragged and a wrong tap is one row off, so nothing depends on hitting one row. | open, decide with the owner |
| S27-known-1 | Known limit (S27): the date wheels show Gregorian months in a locale whose calendar has other ones (Persian, Islamic, Hebrew, S27-j). The owner chose to do their own months as a task of its own. | open, task [S58](plan/tasks/S58-date-picker-calendars.md) |
| S27-known-2 | Known limit (S27): no real screen reader and no real iPhone run was done for the wheel pickers. Roles, names and the active option were checked through the accessibility tree and axe, touch through Chromium's own touch input. The owner accepted this gap for the merge on 2026-12-24. | open, needs a run by hand after the merge |
| S27-known-4 | Known limit (S27): in a calendar whose years start again (Japanese, Taiwanese) a typed year is a year of the era that is shown. A year of another era is reached by turning the wheel or with the arrow keys. | open |
| S26-open-1 | S26: `glass-keyboard-accessory` and the texted code of `glass-digit-entry` were tested with a fake visual viewport and a simulated autofill, because no browser opens a keyboard or gets a text message in a test. Check both on a real iPhone and an Android phone (story `Components/Keyboard accessory`, `Live`). | open, needs a device |
| S26-known-1 | Known limit (S26): an app that sets `interactive-widget=resizes-content` or `navigator.virtualKeyboard.overlaysContent` hides the keyboard from `visualViewport`, so the keyboard accessory stays hidden. | open, decide when an app needs it |
| S33-open-1 | S33: the back swipe was tested with real touch events in Chromium only. In a Safari tab on an iPhone the browser has its own swipe from the screen edge, which may win from ours; then the browser goes back and the stack follows without a second animation. Check on a real iPhone, in a tab and as a Home Screen app. | open, needs a device |
| S33-known-1 | Known limit (S33): no real screen reader run was done for `glass-nav-bar` and `glass-nav-stack`. Roles, names, headings and focus were checked in the DOM and with axe only. | open, needs a run by hand |
| S33-known-3 | Known limit (S33): text that is selected with a long press and then dragged towards back, inside the content of a stack, may go back a screen. `back-swipe="edge"` avoids it. | open, needs a device |
| S33-known-4 | Known limit (S36, found in S33): on load the compact split view puts its stack in place in silent steps, each in a document view transition of about 250 ms. The browser ignores the pointer during those, so a view with three panes does not react for about half a second. The `viewTransition` option of `NavigationStack` could switch them off. | open, own task |
| S33-known-2 | Known limit (S33): `path` starts again after a reload. The history entries stay, but the app sets the starting `path` itself (for example from the URL). | open, decide when an app needs it |
| S33-follow-1 | S33: a subtitle under the title (kit: 15 px, grey), a menu of earlier screens on a long press of the back button, and a large title that snaps open or shut when the scroll ends half way. Not built: the task does not list them. The kit's grey for the subtitle would need a contrast exception. | open, revisit when an app asks |
| S31-open-1 | S31: the choices S31-a to S31-m of `glass-command-palette` marked "not confirmed by the owner", and its provisional sizes (S31-i). | open, confirm with the owner |
| S31-known-1 | Known limit (S31): `glass-command-palette` was heard with Orca 46 and Firefox only, not with VoiceOver or NVDA, and it was not used with a real on-screen keyboard (tested with a set inset). Orca 46 does not read the result count: it ignores text that is inserted while an option is active (`event_manager.py`, "suspected spam"), in any listbox. It does read "No results". | open, needs a device |
| S19-known-1 | Known limit (S19-i): with `editMenu: apple`, iOS Safari still shows its own selection callout next to `glass-edit-menu`, because the page cannot hide it (`-webkit-touch-callout: none` covers links and images only, not selected text). Both menus can show at once. | open, no fix known |
| S19-known-2 | Known limit (S19): `glass-edit-menu` cannot reach a text control inside a closed shadow root; such a control only gets the menu for page-wide document selections. | open |
| S19-open-1 | Found in S19, likely true for every menu: a destructive (red) menu item on `clear` glass in light mode fails the contrast check. Which colour should it take there? Nothing is changed for it. | open, decide with the owner |

## To be confirmed

Prototype questions. The owner asked to skip these for now (2026-12-13). Proposals by the lead; not decisions.
Each must be re-read against the two principles in decisions.md (library, not framework; browser default, Apple by config).

| # | Question | Proposed decision | Reason |
|---|---|---|---|
| Glass level by size | Should a large glass surface look frostier than a small one at the same level? G8a did this; G8b levels do not. | A level looks the same at every size; the app picks a thicker level for large surfaces | The owner chose the level values from one picture; a hidden size rule would make a level look different from that picture |
| Q17 | Icon animation | CSS/WAAPI presets; path morph for a few hero icons | Zero runtime; follow-up per Q16 |
| S23 follow-ups | Slider tick marks, min and max symbols beyond the `leading` and `trailing` slots, a vertical slider, a circular slider, a stepper that wraps (`wraps`) | Not built in S23 (decision S23-h). Revisit when an app asks | The task asked for the plain slider and stepper; each of these needs its own look and keyboard rules |
| S30-follow-1 | Colour well and picker: saved colours, Display P3 colours, dragging a colour from one well to another (HIG macOS). Image well: copying its image with Cmd+C | Not built in S30. Revisit when an app asks | Each needs its own storage, value format or drag rules, and the task does not list them |
| S30-follow-2 | Measure the kit pages "Color Pickers" (507:26010), "Color Wells" (207:14472) and "Image Wells" and replace the PROVISIONAL sizes of S30-j | Do it with the next Figma run | The kit is the source of sizes (Q27) |
| S19-follow-1 | A pull-down button with its own primary action and the menu on long press (HIG, Safari Tabs) | Not built in S19 (decision S19-l). Revisit when an app asks | A different behaviour that needs its own tag or attribute |

The S19 Menus 2 questions were answered on 2026-12-23 and moved to decisions.md (S19-a to S19-w).
The S07 Toggles questions were answered on 2026-12-18 and moved to decisions.md (S07-a to S07-h).
The S41 Progress questions were answered on 2026-12-18 and moved to decisions.md (S41-a to S41-i).
The S12 Alert questions were answered on 2026-12-23 and moved to decisions.md (S12-a to S12-q).
The S16 Table and outline view questions were answered on 2026-12-23 and moved to decisions.md (S16-b, S16-d, S16-e, S16-f, S16-h, S16-i).
