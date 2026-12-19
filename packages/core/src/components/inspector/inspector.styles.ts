import { css } from 'lit';

/**
 * Styles of `glass-inspector` (S36). Regular width: a column at the trailing end of the row, with a line and the divider on
 * its leading edge. The width is the pane width times `--glass-inspector-reveal` (a motion channel, 0 to 1), so the layout
 * opens and closes with the motion. Compact width (S36-b): a sheet-like overlay from the bottom edge, full width, up to the
 * height of a large sheet of the split view (the overlay is positioned in the view, which is its containing block), with the
 * sheet radius, background and shadow. The overlay slides on the `y` motion channel.
 * Only logical properties are used, so right-to-left text needs no code.
 */
export const inspectorStyles = css`
  :host {
    /* Like the panes, it shrinks toward its minimum when the row is narrow. */
    flex: 0 1 auto;
    /* The room opens from nothing: the minimum grows with the reveal. */
    min-inline-size: calc(var(--_glass-pane-min-width) *var(--glass-inspector-reveal, 1));
    inline-size: calc(var(--_glass-pane-width) * var(--glass-inspector-reveal, 1));
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }
  :host(:state(closed)) {
    display: none;
  }
  /* The content keeps its width while the column opens and closes, and is cut at the edge of the column. */
  :host(:state(revealing)) {
    overflow: clip;
  }
  [part='base'] {
    inline-size: var(--_glass-pane-width, 100%);
    border-inline-start: var(--glass-size-split-divider-width) solid var(--glass-color-separator);
  }
  [part='divider'] {
    /* Centred on the line, which is the first px inside the pane. */
    inset-inline-start: calc(var(--_glass-divider-hit) / -2 + var(--glass-size-split-divider-width) / 2);
  }

  /* Compact: the overlay. It sits in the split view (the view is its containing block), not in the window. */
  /* The view says so (the stacked state): it is compact by the size class, or the row is too narrow for its panes. */
  :host(:state(stacked)) {
    position: absolute;
    min-inline-size: 0;
    inset-inline: 0;
    inset-block-end: 0;
    /* Keeps the content clear of the home indicator. */
    padding-block-end: env(safe-area-inset-bottom);
    inline-size: auto;
    /* The height of a large sheet, of the view: a definite maximum, so the content scrolls inside it. */
    max-block-size: calc(100% - var(--glass-space-sheet-large-top));
    border-start-start-radius: var(--glass-radius-sheet);
    border-start-end-radius: var(--glass-radius-sheet);
    background: var(--glass-color-sheet-opaque);
    box-shadow: var(--glass-shadow-sheet);
    overflow: clip;
    z-index: 1;
  }
  /* A flex column, so the content takes what the maximum leaves and scrolls. (Not for a closed inspector: it is display: none.) */
  :host(:state(stacked):not(:state(closed))) {
    display: flex;
    flex-direction: column;
  }
  :host(:state(stacked)) [part='base'] {
    inline-size: auto;
    block-size: auto;
    flex: 0 1 auto;
    min-block-size: 0;
    /* The overlay is as high as its content, up to the large sheet: longer content scrolls. */
    overflow: auto;
    overscroll-behavior: contain;
    border-inline-start: 0;
  }
  :host(:state(stacked)) [part='divider'] {
    display: none;
  }
  @media (forced-colors: active) {
    [part='base'] {
      border-inline-start-color: CanvasText;
    }
  }
`;
