# Open questions

Full wording, options and sources for each item: [hig/README.md, section 6](hig/README.md). The `Q` numbers match that table.
Nothing here is decided until the owner confirms it. Confirmed items move to [decisions.md](decisions.md).

## Open

Questions the lead cannot answer alone.

| # | Question | Asked |
|---|---|---|
| Q22 | Which webviews are first-class; may Linux WebKitGTK degrade? | round 1: owner wanted a WebKitGTK test first. Test done: blur works, SVG lens falls back, WebGL works; speed unknown (no GPU in the test). Ready to ask. |
| Q30 | Glass method policy. Owner's lean (2026-12-13, not a decision): prefer WebGL for its quality, with fallbacks when a page cannot handle it; possibly WebGL only for prominent elements (clock, hero surfaces, tab bar) and CSS/SVG for the rest. Benchmarks are closed (doc 12); the iPhone Full app run fits the "prominent elements only" idea. Replaces the lead's proposal under Q4. | ready to ask, first thing in the build phase |
| Q23 | Tag prefix and library name | later |
| Q26 | Who signs off the licence reading (fonts, icons)? | later |

## To be confirmed

Answered by the lead as a proposal. Not a decision; nobody builds on it yet.
"After prototypes" means the proposal is checked against a prototype before it is put to the owner.

| # | Question | Proposed decision | Reason | When |
|---|---|---|---|---|
| Q2 | Out of scope | Skip tvOS/watchOS/visionOS, lockups, activity rings, digit entry, system experiences, fake OS window chrome | No web analogue; shell owns the window | round 2 |
| Q5 | Where WebGL lives | Separate optional package, app-placed glass root | Canvas is decorative and removable | after prototypes |
| Q6 | Backdrop for full refraction | App-supplied texture; html-in-canvas experimental only | html-in-canvas is Chromium 157+ only | after prototypes |
| Q7 | Reduce Transparency / Increase Contrast | Media query plus manual attribute; Apple-like "frostier" look | Safari lacks the media query | after prototypes |
| Q8 | GPU budget | Cap on glass surfaces, silent CSS fallback | 16-context cap | after prototypes |
| Q9 | Native window materials | Opt-in host-bridge adapter | Window-level, macOS only | round 2 |
| Q10 | Spring solver | Own small closed-form solver | Formulas verified, needs are small | after prototypes |
| Q11 | Motion tokens | One TS token source generates CSS `linear()`; duration/bounce vocabulary | Matches Apple, one source for CSS and JS | after prototypes |
| Q12 | Reduce Motion | Apple rule only: fades, no bounce, keep 1:1 drag | HIG and WWDC agree | round 2 |
| Q13 | Scrolling | Native scroll everywhere; rubber band only in sheets and custom scrollers | Native already matches | round 2 |
| Q14 | Font story | Tokens plus system font stack; optional Inter package later | SF cannot be shipped | round 2 |
| Q15 | Type units | rem tokens plus a text-scale variable; body size by platform skin | Dynamic Type equivalent | round 2 |
| Q16 | Icon source | Small in-house icon subset plus a registry for bring-your-own | SF Symbols barred | round 2 |
| Q17 | Icon animation | CSS/WAAPI presets; path morph for a few hero icons | Zero runtime | after prototypes |
| Q18 | Native inputs | Wrap and restyle native inputs where a11y and mobile pickers win | Custom loses autofill, IME | round 2 |
| Q19 | Forms | All value controls form-associated from day one | ElementInternals is safe | round 2 |
| Q20 | Sheets, gestures, router | JS pointer-driven sheets and swipes; router by events only | Scroll snap cannot be tuned | after prototypes |
| Q21 | Browser floor | Safari 26.2 / Chrome 135 / Firefox 147 | No fallbacks needed for popover, anchor | round 2 |
| Q24 | Packages | Core plus opt-in packages (effects, fonts, icons, recipes) | Keeps core small | round 2 |
| Q25 | Theming | Accent color plus optional display font | Keeps the Apple look | round 2 |
| Q29 | One-maintainer code | Derive our own from public formulas; copy only with a clear licence | Several sources have no licence file | round 2 |
