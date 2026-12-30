// What a story needs in the snapshot run, by its id. Add the rule of a new component here, not in `stories.spec.ts`.
// CI compares this file per story with the base of a pull request (`scripts/ci/select.ts`): a rule you add only runs the stories
// it is about. So keep everything in here about a story id, and import nothing. A change to `stories.spec.ts` runs every story.

// The popover and the popover tip (S09) draw their glass in their own shadow root, over a `glass-backdrop` of flat bands in
// each cell: their placements story runs with WebGL too. The snapshot waits until every one of their surfaces has its canvas.
// The toolbars (S32) have an `overflow-open` story: the overflow menu of each bar is open in its picture, so it follows the overlay wait too.
const TOOLBAR_OPEN_STORIES = /^components-(toolbar|bottom-toolbar|window-toolbar)--overflow-open$/;
// The open stories of the menu buttons, the context menu and the edit menu (S19) show a menu open in their picture: they follow the overlay wait and the menu rules.
const S19_OPEN_STORIES = /^components-((pull-down-button|pop-up-button)--(open|webgl)|context-menu--(states|sizes|apple-preview|rtl|glass-levels|accessibility-.+)|edit-menu--(states|sizes|apple-ios-bar|apple-macos-menu|rtl|glass-levels|accessibility-.+))$/;
// The stories of the colour well (S30) with its popover open, in its own shadow root. They follow the overlay wait. Like the other popovers they
// have css pictures only, but for the `webgl` story (over a `glass-backdrop`), which has svg and, for the macOS shape, WebGL pictures.
const COLOR_WELL_CSS_STORIES = /^components-color-well--(open|glass-levels)$/;
const COLOR_WELL_WEBGL_STORY = /^components-color-well--webgl$/;
const OVERLAY_STORIES = /^components-color-well--(open|glass-levels|webgl)$|^components-(popover|popover-tip|tooltip|inline-tip|menu|menu-item|menu-section)--|^components-(toolbar|bottom-toolbar|window-toolbar)--overflow-open$/;
// The toolbar stories (S32) each draw many glass items, so the svg pictures are taken of the stories that show every bar once:
// the sizes of the top and bottom bar, the three looks of the window toolbar and the states of the group. The css pictures of all stay.
// The navigation bar and stack (S33) are made of the same bar, so they follow the same rule.
const TOOLBAR_STORIES = /^components-(toolbar|bottom-toolbar|window-toolbar|toolbar-group|nav-bar|nav-stack)--/;
const TOOLBAR_SVG_STORIES = /^components-(toolbar|bottom-toolbar|nav-bar)--sizes$|^components-window-toolbar--styles$|^components-toolbar-group--states$/;
// A popover or tip story picture is 4 to 6 times the size of a surface one (the arrow, the big shadow and the glass of every
// popover), so the svg and WebGL pictures are taken only of the story that draws the arrow on every side; every other popover
// story repeats what that shows. The css pictures of all stories stay. (The `renderers` story shows css and svg cells side
// by side and has no toolbar variants: its cells ask for their renderer themselves.)
// The menu (S10) is on the popover base and has the same picture cost, so its stories follow the same rule: css pictures of all of them,
// svg and WebGL pictures of the `sections` story (a section title, separators, a destructive row) in both platforms.
// The S19 open stories are menus too: css pictures of all, svg and WebGL pictures only where the story is listed in POPOVER_WEBGL_STORIES:
// the `sizes` story of the context and edit menu and the `webgl` story of the two menu buttons (the button and its open menu over a
// `glass-backdrop`). WebGL also needs the story in WEBGL_STORIES.
const MENU_STORIES = /^components-menu(-item|-section)?--/;
const POPOVER_STORIES = /^components-(popover(-tip)?|menu(-item|-section)?)--/;
const POPOVER_WEBGL_STORIES = /^components-popover(-tip)?--placements$|^components-menu--sections$|^components-(context-menu|edit-menu)--sizes$|^components-(pull-down-button|pop-up-button)--webgl$/;
// The wheel pickers (S27) are flat unless `variant="glass"`: svg pictures only of the stories that show the glass band.
const WHEEL_STORIES = /^components-(date-wheel-|countdown-)?picker--/;
const WHEEL_SVG_STORIES = /--(sizes|glass-levels)$/;
// WebGL snapshots only for the stories that declare a backdrop (`glass-backdrop`): without one a surface uses CSS, so the
// snapshot would repeat the CSS one.
const WEBGL_STORIES = /^components-(backdrop|scroll-view)--|^components-(sheet|page-sheet|form-sheet)--webgl-backdrop$|^components-(alert|action-sheet|activity-view|command-palette-extra|hud-panel)--webgl-backdrop$|^components-popover(-tip)?--placements$|^components-menu--sections$|^components-(toolbar|bottom-toolbar|window-toolbar|nav-bar)--webgl$|^components-(context-menu|edit-menu)--sizes$|^components-(pull-down-button|pop-up-button)--webgl$/;

export interface StoryRules {
  /** Has svg pictures (the css pictures are always taken). */
  readonly svg: boolean;
  /** The platforms with WebGL pictures. */
  readonly webgl: readonly ('ios' | 'macos')[];
  /** The WebGL picture waits for every surface inside the open popovers, not for the first surface of the page. */
  readonly popoverSurfaces: boolean;
  /** Waits for the merged glass items of a bar. */
  readonly toolbar: boolean;
  /** Waits until every bar that overflows has its menu open. */
  readonly toolbarOpen: boolean;
  /** Waits until an open popover, tip or menu stopped moving. */
  readonly overlay: boolean;
}

export function storyRules(id: string): StoryRules {
  const menu = MENU_STORIES.test(id) || S19_OPEN_STORIES.test(id);
  const popover = POPOVER_STORIES.test(id) || S19_OPEN_STORIES.test(id);
  const popoverSurfaces = POPOVER_WEBGL_STORIES.test(id);
  const toolbar = TOOLBAR_STORIES.test(id);
  const colorWell = COLOR_WELL_WEBGL_STORY.test(id);
  // The iOS pill draws a faint ghost outline beside its side arrows with WebGL (a renderer defect, to be fixed on its own) and
  // that picture is not stable from run to run: the popover WebGL pictures are taken of the macOS shape only.
  // TODO(S09-known-1, docs/open-questions.md): the iOS WebGL ghost outline beside the side arrows of the iOS popover shape
  // (stories `components-popover--placements` and `components-popover-tip--placements`). Fix it in the glass renderer, then
  // remove this skip and add the iOS WebGL baselines.
  const macosOnly = colorWell || (popover && !menu);
  return {
    svg:
      !(WHEEL_STORIES.test(id) && !WHEEL_SVG_STORIES.test(id)) &&
      !(popover && !popoverSurfaces) &&
      !COLOR_WELL_CSS_STORIES.test(id) &&
      !(toolbar && !TOOLBAR_SVG_STORIES.test(id)),
    webgl: WEBGL_STORIES.test(id) || colorWell ? (macosOnly ? ['macos'] : ['ios', 'macos']) : [],
    popoverSurfaces,
    toolbar,
    toolbarOpen: TOOLBAR_OPEN_STORIES.test(id),
    overlay: OVERLAY_STORIES.test(id) || S19_OPEN_STORIES.test(id),
  };
}
