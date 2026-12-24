# Tasks

One task = one agent session = one pull request against `develop`.
Source plan: [component-registry.md](../component-registry.md). Tracker data: the inlined JSON in [index.html](../tracker/index.html).

| Count | |
|---|---|
| Groundwork tasks (G) | 37 |
| Component tasks (S) | 57 |
| Total | 94 |

## How the list was made

- One task per G item. Split in two: G4, G8, G12, G15, G16, G24 (IDs `a`, `b`).
- One task per registry Group. Big groups split, with a number in the title (for example "Menus 2").
- Order follows dependencies (D: P7), including shared base classes (registry B5).
- Moved later than their tier because of a dependency:
  - S31 command palette: needs the search field (S25).
  - S44 web view: needs the progress bar (S41).
  - S56 top shelf: needs the card lockup (S55).
- Every component task depends on G25 and G26 (directly or through another S task), because the definition of done checks the wrappers.
- `glass-spinner` (C0-09) is built in pilot G24b, not S05, because the button's loading state needs it (D: P7).
- G30 (README banner) is not from the registry. It is last on purpose: it shows off the finished components, and it is designed together with the owner.

## Done when (every task)

- The task's own "Done when" list is met.
- Tracker: the agent sets the task status by editing the `"status"` value of the task's line in the inlined JSON in [tracker/index.html](../tracker/index.html), as described in [tracker/README.md](../tracker/README.md): "progress" at start, "review" when the pull request is open, "done" after the merge. The edit travels in the task's own pull request.

## Index (build order)

| ID | Title | Phase | Tier | Group | Depends on | File |
|---|---|---|---|---|---|---|
| G1 | Package conventions | groundwork | | Foundation | none | [G01](G01-package-conventions.md) |
| G2 | Base element class | groundwork | | Foundation | G1 | [G02](G02-base-element-class.md) |
| G3 | Configuration system | groundwork | | Foundation | G2 | [G03](G03-configuration-system.md) |
| G4a | Colour tokens and token pipeline | groundwork | | Tokens | G1 | [G04a](G04a-colour-tokens.md) |
| G4b | Type, spacing, radii and size tokens | groundwork | | Tokens | G4a | [G04b](G04b-type-spacing-size-tokens.md) |
| G5 | Icons | groundwork | | Icons | G4b | [G05](G05-icons.md) |
| G6 | Inter font add-on | groundwork | | Tokens | G4b | [G06](G06-inter-font-add-on.md) |
| G7 | Motion foundation | groundwork | | Motion | G2, G3, G4b | [G07](G07-motion-foundation.md) |
| G8a | Glass surface core and CSS renderer | groundwork | | Glass | G2, G3, G4b, G7 | [G08a](G08a-glass-surface-core.md) |
| G8b | Glass levels and accessibility modes | groundwork | | Glass | G8a | [G08b](G08b-glass-levels-and-modes.md) |
| G9 | SVG renderer | groundwork | | Glass | G8a | [G09](G09-svg-renderer.md) |
| G10 | WebGL renderer | groundwork | | Glass | G8a | [G10](G10-webgl-renderer.md) |
| G11 | Auto-pick helper and watchdog | groundwork | | Glass | G8a, G9, G10 | [G11](G11-auto-pick-and-watchdog.md) |
| G12a | Press, hover and focus ring | groundwork | | Interaction | G2, G7 | [G12a](G12a-press-hover-focus.md) |
| G12b | Roving focus, listbox and key maps | groundwork | | Interaction | G12a | [G12b](G12b-roving-focus-listbox.md) |
| G13 | Form association | groundwork | | Interaction | G2 | [G13](G13-form-association.md) |
| G14 | Accessibility helpers | groundwork | | Accessibility | G2, G3 | [G14](G14-a11y-helpers.md) |
| G15a | Popover layer | groundwork | | Overlays | G7, G12b, G14 | [G15a](G15a-popover-layer.md) |
| G15b | Dialog and modal layer | groundwork | | Overlays | G15a | [G15b](G15b-dialog-modal-layer.md) |
| G16a | Drag and gestures | groundwork | | Interaction | G3, G7 | [G16a](G16a-drag-and-gestures.md) |
| G16b | Scrolling and drag and drop | groundwork | | Interaction | G16a | [G16b](G16b-scrolling-and-dnd.md) |
| G17 | Layout and environment | groundwork | | Platform | G3, G4b | [G17](G17-layout-and-environment.md) |
| G18 | Navigation and app state | groundwork | | Platform | G7, G16a | [G18](G18-navigation-and-app-state.md) |
| G19 | Localisation helpers | groundwork | | Platform | G1 | [G19](G19-localisation-helpers.md) |
| G20 | Storybook pattern | groundwork | | Tooling | G1, G3 | [G20](G20-storybook-pattern.md) |
| G21 | Test pattern | groundwork | | Tooling | G20 | [G21](G21-test-pattern.md) |
| G22 | Custom elements manifest | groundwork | | Tooling | G1 | [G22](G22-custom-elements-manifest.md) |
| G23 | Definition of done | groundwork | | Tooling | G20, G21, G22 | [G23](G23-definition-of-done.md) |
| G24a | Pilot: surface and Tabler icon | groundwork | | Pilot | G5, G6, G8b, G11, G13, G15b, G16b, G17, G18, G19, G23 | [G24a](G24a-pilot-surface-and-icon.md) |
| G24b | Pilot: spinner, button and switch | groundwork | | Pilot | G24a | [G24b](G24b-pilot-button-and-switch.md) |
| G25 | React wrappers | groundwork | | Wrappers | G22, G24b | [G25](G25-react-wrappers.md) |
| G26 | Vue wrappers | groundwork | | Wrappers | G22, G24b | [G26](G26-vue-wrappers.md) |
| S01 | Glass: effect group | components | 0 | Glass | G25, G26 | [S01](S01-glass-effect-group.md) |
| S02 | Icons: SVG icon | components | 0 | Icons | G25, G26 | [S02](S02-svg-icon.md) |
| S03 | Text and images | components | 0 | Text and images | G25, G26 | [S03](S03-text-and-images.md) |
| S04 | Layout: separator and scroll view | components | 0 | Layout | G25, G26 | [S04](S04-layout.md) |
| S05 | Small indicators | components | 0 | Small indicators | G25, G26 | [S05](S05-small-indicators.md) |
| S06 | Buttons | components | 1 | Buttons | S01 | [S06](S06-buttons.md) |
| S07 | Toggles | components | 1 | Toggles | G25, G26 | [S07](S07-toggles.md) |
| S08 | Text input | components | 1 | Text input | G25, G26 | [S08](S08-text-input.md) |
| S09 | Popovers and help | components | 4 | Popovers and help | G25, G26 | [S09](S09-popovers-and-help.md) |
| S10 | Menus 1: menu core | components | 4 | Menus | S03, S09 | [S10](S10-menus-core.md) |
| S11 | Sheets 1: sheet | components | 4 | Sheets | G25, G26 | [S11](S11-sheet.md) |
| S12 | Dialogs 1: alert | components | 4 | Dialogs | S11 | [S12](S12-alert.md) |
| S13 | Lists 1: list, section and row | components | 3 | Lists | S04, S05 | [S13](S13-lists-core.md) |
| S14 | Lists 2: swipe actions and form row | components | 3 | Lists | S13 | [S14](S14-swipe-actions-and-form-row.md) |
| S15 | Grids: collection and carousel | components | 3 | Grids | S04 | [S15](S15-grids.md) |
| S16 | Tables and trees 1: table and outline view | components | 3 | Tables and trees | S13, S05 | [S16](S16-table-and-outline.md) |
| S17 | Tables and trees 2: column view and tree | components | 3 | Tables and trees | S13, S05 | [S17](S17-column-view-and-tree.md) |
| S18 | Boxes | components | 3 | Boxes | S05 | [S18](S18-boxes.md) |
| S19 | Menus 2: menu buttons, context and edit menus | components | 4 | Menus | S10 | [S19](S19-menu-buttons-and-context-menus.md) |
| S20 | Sheets 2: page, form and full-screen sheets | components | 4 | Sheets | S11 | [S20](S20-sheet-variants.md) |
| S21 | Dialogs 2: action sheet and activity view | components | 4 | Dialogs | S11, S09, S15 | [S21](S21-action-sheet-and-activity-view.md) |
| S22 | Panels | components | 4 | Panels | S11 | [S22](S22-panels.md) |
| S23 | Value 1: slider and stepper | components | 2 | Value | G25, G26 | [S23](S23-slider-and-stepper.md) |
| S24 | Value 2: segmented control and rating | components | 2 | Value | G25, G26 | [S24](S24-segmented-control-and-rating.md) |
| S25 | Search and text 1: search, combo box and token field | components | 2 | Search and text | S07, S08 | [S25](S25-search-combo-token.md) |
| S26 | Search and text 2: digit entry and keyboard accessory | components | 2 | Search and text | G25, G26 | [S26](S26-digit-entry-and-keyboard-accessory.md) |
| S27 | Pickers 1: wheel pickers | components | 2 | Pickers | G25, G26 | [S27](S27-wheel-pickers.md) |
| S28 | Pickers 2: calendar and clock picker | components | 2 | Pickers | S27 | [S28](S28-calendar-and-clock.md) |
| S29 | Pickers 3: compact date and time pickers | components | 2 | Pickers | S28, S09 | [S29](S29-compact-date-time-pickers.md) |
| S30 | Colour and image | components | 2 | Colour and image | S23, S24, S09 | [S30](S30-colour-and-image.md) |
| S31 | Menus 3: command palette | components | 4 | Menus | S25, S13, S09 | [S31](S31-command-palette.md) |
| S32 | Toolbars | components | 5 | Toolbars | S01, S04, S06, S10 | [S32](S32-toolbars.md) |
| S33 | Navigation bar and stack | components | 5 | Navigation bar | S32 | [S33](S33-navigation-bar-and-stack.md) |
| S34 | Tabs 1: tab bar | components | 5 | Tabs | S04, S05 | [S34](S34-tab-bar.md) |
| S35 | Tabs 2: search tab and tab view | components | 5 | Tabs | S34, S25, S24, S18 | [S35](S35-search-tab-and-tab-view.md) |
| S36 | Sidebar and split 1: split view | components | 5 | Sidebar and split | G25, G26 | [S36](S36-split-view.md) |
| S37 | Sidebar and split 2: sidebar | components | 5 | Sidebar and split | S36, S13, S18, S05 | [S37](S37-sidebar.md) |
| S38 | Search: search bar and scope bar | components | 5 | Search | S25, S09, S32, S24 | [S38](S38-search-bar.md) |
| S39 | Paging and path | components | 5 | Paging and path | S04, S10 | [S39](S39-paging-and-path.md) |
| S40 | App shells | components | 5 | App shells | S13, S32, S33, S34, S36, S37 | [S40](S40-app-shells.md) |
| S41 | Progress | components | 6 | Progress | S04 | [S41](S41-progress.md) |
| S42 | Gauges | components | 6 | Gauges | G25, G26 | [S42](S42-gauges.md) |
| S43 | Messages | components | 6 | Messages | S03, S06 | [S43](S43-messages.md) |
| S44 | Content 1: web view | components | 3 | Content | S41 | [S44](S44-web-view.md) |
| G29 | Chart library research | groundwork | | Research | G4b, G7 | [G29](G29-chart-library-research.md) |
| S45 | Content 2: charts | components | 3 | Content | G29, G25, G26 | [S45](S45-charts.md) |
| G27 | Native window material helper | groundwork | | Platform | G8a | [G27](G27-native-window-material.md) |
| S46 | Home screen | components | 7 | Home screen | S03, S10 | [S46](S46-home-screen.md) |
| S47 | Live Activities | components | 7 | Live Activities | S46, S41 | [S47](S47-live-activities.md) |
| S48 | Notifications | components | 7 | Notifications | S43 | [S48](S48-notifications.md) |
| S49 | System bars | components | 7 | System bars | S07, S46 | [S49](S49-system-bars.md) |
| S50 | Watch and TV 1: complications and watch faces | components | 7 | Watch and TV | S42, S03 | [S50](S50-complications-and-watch-faces.md) |
| S51 | Desktop 1: window and window controls | components | 8 | Desktop | S32 | [S51](S51-window.md) |
| S52 | Desktop 2: menu bar and dock | components | 8 | Desktop | S10, S46 | [S52](S52-menu-bar-and-dock.md) |
| G28 | TV focus engine | groundwork | | Platform | G7, G12b | [G28](G28-tv-focus-engine.md) |
| S53 | TV 1: layered image and TV keyboard | components | 9 | TV | G28, G25, G26 | [S53](S53-layered-image-and-tv-keyboard.md) |
| S54 | TV 2: player controls | components | 9 | TV | S23 | [S54](S54-player-controls.md) |
| S55 | Lockups | components | 9 | Lockups | S53, S03 | [S55](S55-lockups.md) |
| S56 | Watch and TV 2: top shelf | components | 7 | Watch and TV | S55 | [S56](S56-top-shelf.md) |
| S57 | Vision: ornament and window | components | 9 | Vision | S32, S51 | [S57](S57-vision.md) |
| G31 | Glass morph engine | groundwork | | Motion | G7, G8a, G15a, S01 | [G31](G31-glass-morph-engine.md) |
| G30 | README banner: showcase app | groundwork | | Docs | all S tasks | [G30](G30-readme-banner-showcase.md) |

## Coverage check

All 150 registry components, each in exactly one task (checked against the registry tables and the tracker data in tracker/index.html).

| Tier | Name | Registry | In tasks | Tasks |
|---|---|---|---|---|
| 0 | Primitives | 14 | 14 | G24a (2), G24b (1), S01 (1), S02 (1), S03 (4), S04 (2), S05 (3) |
| 1 | Core controls | 14 | 14 | G24b (2), S06 (3), S07 (5), S08 (4) |
| 2 | Value and special inputs | 19 | 19 | S23 (2), S24 (2), S25 (3), S26 (2), S27 (3), S28 (2), S29 (2), S30 (3) |
| 3 | Containers and layout | 18 | 18 | S13 (3), S14 (2), S15 (2), S16 (2), S17 (2), S18 (5), S44 (1), S45 (1) |
| 4 | Overlays and menus | 21 | 21 | S09 (4), S10 (3), S11 (1), S12 (1), S19 (4), S20 (3), S21 (2), S22 (2), S31 (1) |
| 5 | Navigation and app structure | 24 | 24 | S32 (4), S33 (2), S34 (3), S35 (2), S36 (3), S37 (2), S38 (2), S39 (3), S40 (3) |
| 6 | Status and feedback | 11 | 11 | S41 (4), S42 (4), S43 (3) |
| 7 | System experiences | 16 | 16 | S46 (4), S47 (2), S48 (3), S49 (4), S50 (2), S56 (1) |
| 8 | Desktop and window chrome | 4 | 4 | S51 (2), S52 (2) |
| 9 | tvOS, watchOS and visionOS | 9 | 9 | S53 (2), S54 (1), S55 (4), S57 (2) |
| | **Total** | **150** | **150** | |
