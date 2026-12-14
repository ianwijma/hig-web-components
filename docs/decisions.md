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
| P1 | 2026-12-14 | Config resolution order: setting on the component, then the nearest config area, then the global config, then the built-in default. | docs/plan/component-registry.md |
| P2 | 2026-12-14 | A config area is a `<glass-config>` wrapper element. | docs/plan/component-registry.md |
| P3 | 2026-12-14 | Default platform is automatic: touch devices get iOS sizes, mouse devices get macOS sizes. | docs/plan/component-registry.md |
| P4 | 2026-12-14 | Default glass render mode is CSS. | docs/plan/component-registry.md |
| P5 | 2026-12-14 | Components are built on Lit. | docs/plan/component-registry.md |
| P6 | 2026-12-14 | Events: rely on browser native technology and native events wherever one exists; ideally no events of our own. A custom event is only added when no native event fits, and it is then `glass-` prefixed so it never clashes with a browser event. | docs/plan/component-registry.md |
| P7 | 2026-12-14 | Build order follows dependencies (the "Suggested build order" table in the plan), not tier numbers. | docs/plan/component-registry.md |
| P8 | 2026-12-14 | Non-HIG extras are shipped and marked "extra". Not limited to badge, skeleton, card and toast; the lead may propose more. | docs/plan/component-registry.md |
| P9 | 2026-12-14 | Apple service buttons (Sign in with Apple, Apple Pay and the like) are skipped. This narrows Q2. | docs/plan/component-registry.md |
| P10 | 2026-12-14 | System experiences: use the real browser feature where one exists, and always offer an in-page look-alike component. | docs/plan/component-registry.md |
| P11 | 2026-12-14 | Touch gestures (sheet drag, back swipe, swipe actions, pull to refresh) are on by default, with keyboard alternatives. | docs/plan/component-registry.md |
| P12 | 2026-12-14 | Charts: first research existing chart libraries against our animation and display needs. Use one if it fits; build our own only if none does. Research not done yet. | docs/plan/component-registry.md |
| P13 | 2026-12-14 | Accent colour is a setting on all three levels (global, area, component). Values: Apple system blue (default), the browser accent colour, or a custom colour. This allows both multi-colour and uniform UIs. | docs/plan/component-registry.md |
| P14 | 2026-12-14 | Variants are separate tags (for example an own tag for icon button, secure field, time picker), not attributes on one tag. | docs/plan/component-registry.md |
| P15 | 2026-12-14 | The global-only versus per-component split in plan section A2 is accepted, with two changes. (1) The icon set is not a setting: each supported set gets its own icon wrapper, and sets can be mixed freely. (2) Glass gets about five preset see-through levels, from lightly frosted and not see-through up to clear, instead of only regular and clear. Names of the levels are still open. | docs/plan/component-registry.md |
| P16 | 2026-12-14 | Tag versus attribute: a variant with different behaviour or structure gets its own tag. A variant that only looks different (style, size, colour, role) stays an attribute on the same tag. Refines P14. | docs/plan/component-registry.md |
| P17 | 2026-12-14 | Custom `glass-` events start with: sheet detent change, reorder, sort, swipe action, refresh, navigation push and pop. Each is re-checked against native events when built. Everything else uses native events (P6). | docs/plan/component-registry.md |
| P18 | 2026-12-14 | The 12 proposed extras are kept, marked "extra": svg-icon, avatar, kbd, link, chip, number-field, tree, accordion, carousel, form-row, command-palette, banner. | docs/plan/component-registry.md |
| G1-a | 2026-12-14 | Component file layout: one folder per component, `src/components/<name>/`, holding only `<name>.ts`, `<name>.styles.ts`, `<name>.stories.ts` and `<name>.test.ts`. Class `Glass<Name>`, tag `glass-<name>`. | docs/conventions.md |
| G1-b | 2026-12-14 | Registration: importing a component registers nothing. The app calls `define(GlassButton)`. No register-on-import. | docs/conventions.md |
| G1-c | 2026-12-14 | A custom `glass-` event is documented in two places: a `@fires glass-x - reason` line on the component class, and one central list of all custom events. The check keeps the two in step. | docs/conventions.md |
| G2-a | 2026-12-14 | Components declare properties with standard decorators (`@property` with `accessor`). A Babel step in the build converts them, because Vite 8 does not. Not legacy TypeScript decorators, not plain `static properties`. | docs/conventions.md |
| G2-b | 2026-12-14 | The core package lists Lit as a normal dependency. Lit is not bundled into our files and is not a peer dependency. | docs/conventions.md |
| G2-c | 2026-12-14 | Until G21 builds the test setup, the real-browser tests run in the existing CI `stories` job. G21 moves them into its own runner. | docs/plan/tasks/G02-base-element-class.md |
| G4b-a | 2026-12-14 | `textScale` scales both scalable and fixed text. `textSizing: fixed` only means the browser font size is ignored. | packages/core/src/tokens/metrics.ts |
| G4b-b | 2026-12-14 | The Figma kit has no iOS focus-ring radius. iOS uses the macOS focus-ring radius from the kit. | packages/core/src/tokens/metrics.ts |
| G4b-c | 2026-12-14 | macOS control heights use the Apple AppKit values: small 20, medium 24, large 32. Small and large are not from the Figma kit (exception to Q27). | packages/core/src/tokens/metrics.ts |
| G4b-d | 2026-12-14 | Border, separator, stroke and focus-ring width tokens are part of G4b, with values from the Figma kit (hig/10). Components do not hard-code widths. | packages/core/src/tokens/metrics.ts |
| G4b-e | 2026-12-14 | The macOS focus-ring width is 3.5 plus a 1 inner line (hig/10 lines 341, 682), not the 3 from the summary at line 745. | packages/core/src/tokens/metrics.ts |
| G5-1 | 2026-12-14 | An app passes an icon as an imported value: a build script generates one ES export per Tabler icon, and the app sets `.icon=${tablerHome}`. No name registry, no runtime fetch. `@tabler/icons` is a dev dependency. | docs/plan/tasks/G05-icons.md |
| G5-2 | 2026-12-14 | Icon box = text style font size × scale. Scale is small 0.8, medium 1.0 (default) or large 1.25. | docs/plan/tasks/G05-icons.md |
| G5-3 | 2026-12-14 | Default icon stroke width follows the text weight: 1.5 for regular, 2 for semibold and bold. | docs/plan/tasks/G05-icons.md |
| G5-4 | 2026-12-14 | Right-to-left: a curated list of direction icons in code flips by default; a `flip-rtl` attribute overrides it per icon. | docs/plan/tasks/G05-icons.md |
| G5-5 | 2026-12-14 | No icon animation presets in G5. They wait for Q17. | docs/plan/tasks/G05-icons.md |
| G5-6 | 2026-12-14 | A minimal `glass-svg-icon` is built in G5 as the real second icon set, to prove a page can mix two sets. This moves part of S02 into G5. | docs/plan/tasks/G05-icons.md, docs/plan/tasks/S02-svg-icon.md |
| Q10 | 2026-12-14 | The spring solver is our own small closed-form solver, shaped like the prototype's. No spring library. | docs/plan/tasks/G07-motion-foundation.md, docs/plan/component-registry.md |
| Q11 | 2026-12-14 | Motion tokens come from one TS source that generates CSS `linear()`. A token can be written as duration plus bounce (presets smooth, snappy, bouncy) or as raw stiffness, damping and mass. Both forms are supported. | docs/plan/tasks/G07-motion-foundation.md, docs/plan/component-registry.md |
| G17-1 | 2026-12-14 | Horizontal size class: a container narrower than 640px is `compact`, 640px and wider is `regular`. Answers open question 7 of hig/01. | docs/plan/tasks/G17-layout-and-environment.md |
| G17-2 | 2026-12-14 | G17 delivers both a horizontal and a vertical size class. Vertical: a container lower than 480px is `compact`, 480px and higher is `regular`. | docs/plan/tasks/G17-layout-and-environment.md |
| G29 | 2026-12-14 | Charts are a hybrid: D3 modules (`d3-scale`, `d3-shape`) for the maths only, with our own Lit and SVG rendering and our own motion tokens. No full chart library is adopted. Chosen from a hands-on spike of D3 hybrid, TanStack Charts, Chart.js and Apache ECharts. Closes P12. | docs/hig/14-chart-libraries.md, docs/plan/component-registry.md, docs/plan/tasks/G29-chart-library-research.md |
| G12a-a | 2026-12-14 | The Apple-style focus ring uses the accent colour at 50% opacity, not the kit's fixed #0088FF. | packages/core/src/interaction/focus-ring.ts, docs/conventions.md |
| G12a-b | 2026-12-14 | The Apple-style focus ring is drawn as 3.5 outside the control plus 1 inside over its edge, not 4.5 all outside. | packages/core/src/interaction/focus-ring.ts, docs/conventions.md |
| G21-a | 2026-12-14 | Every CI job is a required check on `develop` (branch protection), including the Playwright `browser` job. A red run cannot be merged. | GitHub branch protection on `develop`, docs/conventions.md |
| Q20 (gestures) | 2026-12-14 | Sheets and swipe gestures are JS pointer-driven (our own pointer tracking with spring physics and keyboard alternatives), not CSS scroll snap. The router part of Q20 is still open. | docs/plan/tasks/G16a-drag-and-gestures.md |
| Q20 (router) | 2026-12-14 | The router works by events only: the navigation stack reports navigation and the app decides what to show. No built-in router in G18. A built-in router stays possible as a later extra task. Closes Q20. | docs/plan/tasks/G18-navigation-and-app-state.md, docs/plan/component-registry.md |
| G9-a | 2026-12-14 | The SVG renderer is built in, like the CSS renderer: the core registry resolves the name `svg` itself, so `renderer="svg"` works with no app-side registration. `registerRenderer` stays internal. | packages/core/src/glass/registry.ts, docs/plan/tasks/G09-svg-renderer.md |
| G8b-a | 2026-12-14 | Glass has five see-through levels, named `frosted`, `thick`, `regular`, `thin`, `clear` (most frosted to clear). Closes the "Glass levels" open question of P15. | docs/plan/component-registry.md, docs/plan/tasks/G08b-glass-levels-and-modes.md |
| G8b-b | 2026-12-14 | The levels use the wide ramp ("Ramp B"), chosen from pictures. Blur 40 / 30 / 20 / 10 / 1 px. Tint alpha light 0.92 / 0.70 / 0.48 / 0.25 / 0.03, dark 0.92 / 0.72 / 0.52 / 0.30 / 0.04. | docs/plan/tasks/G08b-glass-levels-and-modes.md |
| G8b-c | 2026-12-14 | The default glass level is `regular` (level 3, the middle). | docs/plan/component-registry.md |
| G8b-d | 2026-12-14 | The `clear` level gets a 35% dark dim layer behind its content. The other levels have no dim. | docs/plan/tasks/G08b-glass-levels-and-modes.md |
| Q7 | 2026-12-14 | Reduce Transparency and Increase Contrast work through the browser media query plus a manual setting: `transparency` (`auto` / `reduced` / `full`) and `contrast` (`auto` / `more`), global only. Reduced is a near-solid frost; more contrast adds a strong border and bolder text. Look chosen from a picture. | docs/plan/component-registry.md, docs/plan/tasks/G08b-glass-levels-and-modes.md |
| G10-a | 2026-12-14 | The WebGL backdrop is declared in two ways: a JS API `setGlassBackdrop(source)` (image, video, canvas, ImageBitmap or gradient) and a declarative `<glass-backdrop>` element that calls the same API underneath. No `ls-` prefix. | docs/plan/tasks/G10-webgl-renderer.md |
| G10-b | 2026-12-14 | The cap stays at 16 WebGL surfaces (`webglMaxSurfaces`), but it counts only surfaces in view. A surface that is out of view has its WebGL rendering disabled and does not count against the cap. Above 16 in view, the rest fall back to CSS silently. | docs/plan/tasks/G10-webgl-renderer.md |
| G10-d | 2026-12-14 | Backdrops are scoped: a glass surface uses its nearest `<glass-backdrop>` ancestor, so several backdrops work side by side on one page. | docs/plan/tasks/G10-webgl-renderer.md |
| G10-e | 2026-12-14 | The opt-in `webglBackdrop="html-in-canvas"` source is built in G10 itself, not deferred. Where the browser lacks the API, it falls back to CSS. | docs/plan/tasks/G10-webgl-renderer.md |
| G10-c | 2026-12-14 | Glass over glass: both surfaces stay on WebGL. An overlapped surface does not fall back to CSS; the top surface does not have to refract the one below. | docs/plan/tasks/G10-webgl-renderer.md |
| G10-f | 2026-12-14 | For the html-in-canvas source, `<glass-backdrop>` takes the live content in a slot named `live`. The default slot keeps the glass surfaces. | docs/plan/tasks/G10-webgl-renderer.md, packages/core/src/components/backdrop/backdrop.ts |
