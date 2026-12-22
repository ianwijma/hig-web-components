import { css } from 'lit';

/**
 * Styles of `glass-collection`. The collection draws no glass and no box: it lays its items out in a CSS grid and sets the
 * private custom properties the items read for the macOS selection (`--_glass-collection-selection-*`, grey while the
 * collection or the window is not active, accent while it is). Only logical properties are used.
 *
 * The grid holds the ARIA rows (`.row`, `display: contents`), so the layout is the layout of the items alone. `grid`
 * fills the line with as many columns as fit (`--glass-collection-columns` fixes the count); `row` is one line that
 * scrolls inline inside a `glass-scroll-view`.
 */
export const collectionStyles = css`
  :host {
    --_glass-collection-selection-bg: var(--glass-color-selection-inactive);
    --_glass-collection-selection-text: var(--glass-color-label);
    display: block;
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:focus-within:not(:state(window-inactive))) {
    --_glass-collection-selection-bg: var(--glass-color-accent);
    --_glass-collection-selection-text: var(--glass-color-selection-text);
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  .grid {
    --_min-size: var(--glass-collection-item-min-size, var(--glass-size-collection-item-min-size));
    display: grid;
    grid-template-columns: repeat(var(--glass-collection-columns, auto-fill), minmax(var(--_min-size), 1fr));
    gap: var(--glass-collection-gap, var(--glass-space-collection-gap));
    box-sizing: border-box;
    position: relative;
  }
  /* The outline round the item a native drag is over (it sits in the grid, so it scrolls with the items). */
  .drop-indicator {
    position: absolute;
    /* glass-allow-value: the collection sets the place and size as plain numbers of px (--_x from the inline start); 1px only gives them their unit */
    inset-inline-start: calc(var(--_x, 0) * 1px);
    /* glass-allow-value: unit of the plain number, see above */
    inset-block-start: calc(var(--_y, 0) * 1px);
    /* glass-allow-value: unit of the plain number, see above */
    inline-size: calc(var(--_w, 0) * 1px);
    /* glass-allow-value: unit of the plain number, see above */
    block-size: calc(var(--_h, 0) * 1px);
    box-sizing: border-box;
    pointer-events: none;
    border: var(--glass-width-focus-ring) solid var(--glass-color-accent);
    border-radius: var(--glass-radius-small);
  }
  .drop-indicator[hidden] {
    display: none;
  }
  @media (forced-colors: active) {
    .drop-indicator {
      border-color: Highlight;
    }
  }
  .row {
    display: contents;
  }
  /* A finger lifts an item after a long press: the browser's own callout and text selection would open at the same time and cancel the pointer. */
  :host(:state(reorderable)) ::slotted(glass-collection-item) {
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
  /* The row layout: one line of items of the minimum size, scrolled inline by the scroll view. */
  :host(:state(layout-row)) .grid {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: var(--_min-size);
  }
  .scroller {
    display: block;
  }
`;
