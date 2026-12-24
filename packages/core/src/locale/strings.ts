/**
 * UI strings the library puts on screen or into the accessibility tree itself (S09). No translations are bundled
 * (D: S09): the app localises with the attribute that goes with each string, for example `close-label`.
 * Importing this file does nothing (D: Q24).
 */

/** The default accessible name of a close button (sheet close button, grabber, tip X). English, one constant. */
export const DEFAULT_CLOSE_LABEL = 'Close';

/** The default label of the cancel button of an action sheet (S21). English, one constant. The app replaces it with `cancel-label`. */
export const DEFAULT_CANCEL_LABEL = 'Cancel';

/** The default accessible name of the activity view (S21). English, one constant. The app replaces it with `label`. */
export const DEFAULT_SHARE_LABEL = 'Share';

/** The default labels of the built-in activities of the activity view (S21). English. The app replaces them with `copy-label`, `mail-label`, `message-label` and `save-label`. */
export const DEFAULT_ACTIVITY_LABELS = { copy: 'Copy', mail: 'Mail', message: 'Message', save: 'Save' } as const;

/** What the activity view shows and announces when a copy failed (S21). English, one constant. The app replaces it with `copy-error-label`. */
export const DEFAULT_COPY_ERROR_LABEL = 'Could not copy';

/**
 * The default texts of the command palette (S31). English. The app replaces them with `placeholder`, `clear-label`, `empty-label` and
 * `count-label`. The last one is a template that is only announced; its form needs no plural.
 */
export const DEFAULT_COMMAND_PALETTE_LABELS = { placeholder: 'Search', clear: 'Clear', empty: 'No results', count: 'Results: {count}' } as const;

/** The default accessible names of the move and resize handles of a panel (S22). English. They say how, because the keys are not visible. The app replaces them with `move-label` and `resize-label`. */
export const DEFAULT_PANEL_MOVE_LABEL = 'Move, use the arrow keys';
export const DEFAULT_PANEL_RESIZE_LABEL = 'Resize, use the arrow keys';

/** The default accessible name of the increase button of a stepper (S23-d). English, one constant. */
export const DEFAULT_INCREASE_LABEL = 'Increase';

/** The default accessible name of the decrease button of a stepper (S23-d). English, one constant. */
export const DEFAULT_DECREASE_LABEL = 'Decrease';

/** The default accessible name of the previous button of a carousel (S15, OC-8). English, one constant. */
export const DEFAULT_PREVIOUS_LABEL = 'Previous';

/** The default accessible name of the next button of a carousel (S15, OC-8). English, one constant. */
export const DEFAULT_NEXT_LABEL = 'Next';

/**
 * The default label of one carousel slide (S15, OC-8): a template. `{index}` is the 1-based number of the slide and `{count}`
 * the number of slides, so the default reads "2 of 5". English, one constant. The app replaces it with `slide-label`.
 */
export const DEFAULT_SLIDE_LABEL = '{index} of {count}';

/**
 * The default announcement when a collection item was moved by keyboard (S15, OC-8): a template read out through the live
 * region. `{item}` is the label of the item, `{index}` its new 1-based position and `{count}` the number of items, so the
 * default reads "Sunset, moved to position 3 of 12". English, one constant. The app replaces it with `move-label`.
 */
export const DEFAULT_MOVE_LABEL = '{item}, moved to position {index} of {count}';

/** The default accessible name of the "more" button on a reorderable collection item (S15, OC-3, OC-8). English, one constant. The app replaces it with `more-label`. */
export const DEFAULT_MORE_LABEL = 'More';

/** The default label of the menu entry that moves a collection item one place earlier (S15, OC-3, OC-8). English, one constant. The app replaces it with `move-earlier-label`. */
export const DEFAULT_MOVE_EARLIER_LABEL = 'Move earlier';

/** The default label of the menu entry that moves a collection item one place later (S15, OC-3, OC-8). English, one constant. The app replaces it with `move-later-label`. */
export const DEFAULT_MOVE_LATER_LABEL = 'Move later';

/** The default label of the menu entry that moves a collection item to the start (S15, OC-3, OC-8). English, one constant. The app replaces it with `move-to-start-label`. */
export const DEFAULT_MOVE_TO_START_LABEL = 'Move to start';

/** The default label of the menu entry that moves a collection item to the end (S15, OC-3, OC-8). English, one constant. The app replaces it with `move-to-end-label`. */
export const DEFAULT_MOVE_TO_END_LABEL = 'Move to end';

/** The word before the column label in the accessible name of a column resize handle (S16): "Resize Name". English, one constant. */
export const DEFAULT_RESIZE_LABEL = 'Resize';

/**
 * The description of an item of a column view that has items below it (S17): a listbox option cannot carry `aria-expanded`, so this
 * tells a screen reader that choosing it opens a column. English, one constant. The app replaces it with `opens-label`.
 */
export const DEFAULT_OPENS_COLUMN_LABEL = 'Opens a column';

/** The start of the sort announcement of a table (S16): "Sorted by Name, ascending". English, one constant. */
export const DEFAULT_SORTED_BY_LABEL = 'Sorted by';

/** The direction in the sort announcement of a table (S16). English, one constant. */
export const DEFAULT_ASCENDING_LABEL = 'ascending';

/** The direction in the sort announcement of a table (S16). English, one constant. */
export const DEFAULT_DESCENDING_LABEL = 'descending';

/** The default accessible name of the clear button of an image well (S30). English, one constant. The app replaces it with `clear-label`. */
export const DEFAULT_CLEAR_IMAGE_LABEL = 'Clear image';

/** The default texts of the colour picker and the colour well (S30). English. The app replaces them, all or some, with the `strings` property. */
export const DEFAULT_COLOR_STRINGS = {
  title: 'Colors',
  view: 'View',
  grid: 'Grid',
  spectrum: 'Spectrum',
  sliders: 'Sliders',
  hue: 'Hue',
  lightness: 'Lightness',
  red: 'Red',
  green: 'Green',
  blue: 'Blue',
  opacity: 'Opacity',
  hex: 'Hex color',
  eyedropper: 'Pick a color from the screen',
} as const;
