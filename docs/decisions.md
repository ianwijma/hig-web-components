# Decisions

Append only. Each row is a decision the owner confirmed. Question numbers match [hig/README.md, section 6](hig/README.md).

| # | Date | Decision | Written into |
|---|---|---|---|
| Q3 | 2026-12-13 | Target the current Apple design generation only: iOS 27 / macOS 27. | docs/decisions.md (research docs still say "26" in places) |
| Q1 | 2026-12-13 | Mimic both iOS and macOS in one codebase; a platform attribute switches the size set. Prototypes start with iOS. | docs/decisions.md |
| Q28 | 2026-12-13 | Build our own library. The owner looked at all existing candidates and rejected them as half implementations. No adoption or fork. | docs/decisions.md |
| Q27 (part) | 2026-12-13 | Owner has a Figma account and an iPhone or iPad, no Mac with Xcode. Sizes come from Apple's iOS 27 / macOS 27 Figma kit through the Figma API; motion timings from high frame rate recordings on the device. Whether provisional third-party values may ship meanwhile is still open. | docs/decisions.md |
| Benchmarks | 2026-12-13 | Enough benchmark runs. The measuring phase is closed with the results in doc 12 (desktop, Android, one iPhone). No older iPhone run and no further Full app runs are planned; the gaps stay listed in doc 12 as known limits. | docs/hig/12-benchmark-results.md |
| Q27 (motion) | 2026-12-13 | The current motion values in the prototypes are good enough to start with. Device recordings are not needed now; timings can be perfected later. Sizes already come from the Figma kit (doc 10). | docs/decisions.md |
| Research phase | 2026-12-13 | The research and documentation phase is finished. It is delivered in pull request #2. | docs/hig/README.md |
| Principle: library, not framework | 2026-12-13 | "We are a component library, not a framework." Components offer the options; the app developer chooses. | docs/decisions.md |
| Principle: browser default, Apple by config | 2026-12-13 | Wherever there is a choice between Apple's behaviour and a sensible browser alternative, the browser alternative is the default. One global configuration, set once at the top of the app, can switch to Apple's version. | docs/decisions.md |
| Q30 | 2026-12-13 | Every glass component supports all three methods (CSS, SVG, WebGL). The app developer picks the mode; the library does not impose a policy. A developer may use WebGL everywhere if they wish. | docs/decisions.md |
| Q5 | 2026-12-13 | WebGL glass is built into core, not a separate package. | docs/decisions.md |
| Q6 | 2026-12-13 | What WebGL refracts is not decided by the library by default; the developer chooses the mode. Owner notes WebGL works on their iPhone and thinks the "cannot see the page" limit may be solvable by other means later. | docs/decisions.md |
| Auto-pick | 2026-12-13 | The developer chooses the method by hand. The library offers an optional helper that runs a small benchmark, caches the result for next time, and suggests a method. Preference order: WebGL, SVG, CSS. | docs/decisions.md |
| Q2 | 2026-12-13 | Scope is everything in the HIG. Nothing is excluded: TV, watch and Vision Pro patterns, lockups, activity rings, digit entry, system experiences (widgets, Live Activities, notifications, Dynamic Island), Apple service buttons and fake window chrome are all in scope. Reason: the library will be the base for almost everything the owner builds, including a possible TV app on Linux. Order of building is not decided. | docs/decisions.md |
| Q22 | 2026-12-13 | No special treatment for Linux Tauri (WebKitGTK). It is just another browser; no first-class promise and no special work. | docs/decisions.md |
| Q9 | 2026-12-13 | Native window materials: optional helper for Electron and Tauri. | docs/decisions.md |
| Q21 | 2026-12-13 | Browser floor: Safari 26.2, Chrome 135, Firefox 147. | docs/decisions.md |
| Q12 | 2026-12-13 | Reduce Motion follows Apple's rule: movement becomes a fade, no bounce, dragging still follows the finger. | docs/decisions.md |
| Q13 | 2026-12-13 | Scrolling: browser scrolling by default. iOS-style scrolling (also for the sides) can be switched on through the global configuration. | docs/decisions.md |
| Q14 | 2026-12-13 | Fonts: apps use their own fonts. Inter is offered as an optional add-on. Lead's reading: with no font set, the system font stack applies. | docs/decisions.md |
| Q15 | 2026-12-13 | Text sizes: scalable by default. Apple's fixed point sizes can be switched on through the global configuration. | docs/decisions.md |
| Q16 | 2026-12-13 | Icons: no own icon set in the first release. Support one open icon set, the one closest to Apple's, including icon buttons tailored to it. Apple-like animated icons are a follow-up. Which set is still to be researched. | docs/decisions.md |
| Q16 (icon set) | 2026-12-13 | The supported open icon set is Tabler Icons (MIT). Chosen from a side-by-side picture of Tabler, Ionicons, Lucide, Phosphor and Material Symbols Rounded. Framework7 Icons and Cupertino Icons are excluded: they appear derived from Apple's icons. | docs/hig/13-icon-sets.md |
| Q18 | 2026-12-13 | Inputs wrap and restyle the browser's own inputs; fully custom only where the browser one cannot be styled. | docs/decisions.md |
| Q19 | 2026-12-13 | All value controls work in a normal HTML form from day one. | docs/decisions.md |
| Q23 | 2026-12-13 | Tag prefix is `glass-`. | docs/decisions.md |
| Q24 | 2026-12-13 | One package that contains everything (components, all glass methods, Inter font, icon support, native window helper). Apps rely on their bundler's tree shaking to drop what they do not use. No extra work for apps without tree shaking. | docs/decisions.md |
| Q25 | 2026-12-13 | Theming: apps set an accent color and their own font. Shapes, spacing and glass stay Apple-like. | docs/decisions.md |
| Q26 | 2026-12-13 | The owner signs off the licence reading from a one-page summary by the lead. Summary not written yet. | docs/decisions.md |
| Q26 (revised) | 2026-12-13 | No licence summary. Owner: Apple's design is only used as an example for the library, so this is not worth worrying about. Replaces the row above. Unchanged: no Apple fonts, icons or artwork are shipped (Q14, Q16). | docs/decisions.md |
| Q29 | 2026-12-13 | No straight copying of other people's code. Being heavily inspired by it is fine. | docs/decisions.md |
| G1-a | 2026-12-14 | Component file layout: one folder per component, `src/components/<name>/`, holding only `<name>.ts`, `<name>.styles.ts`, `<name>.stories.ts` and `<name>.test.ts`. Class `Glass<Name>`, tag `glass-<name>`. | docs/conventions.md |
| G1-b | 2026-12-14 | Registration: importing a component registers nothing. The app calls `define(GlassButton)`. No register-on-import. | docs/conventions.md |
| G1-c | 2026-12-14 | A custom `glass-` event is documented in two places: a `@fires glass-x - reason` line on the component class, and one central list of all custom events. The check keeps the two in step. | docs/conventions.md |
