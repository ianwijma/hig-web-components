import { css } from 'lit';

/**
 * Styles of `glass-inspector` (S36). Regular width: a column at the trailing end of the row, with a line and the divider on
 * its leading edge. The width is the pane width times `--glass-inspector-reveal` (a motion channel, 0 to 1), so the layout
 * opens and closes with the motion. Compact width (S36-b): a sheet-like overlay from the bottom edge, full width, up to the
 * height of a large sheet, with the sheet radius, background and shadow. The overlay slides on the `y` motion channel.
 * Only logical properties are used, so right-to-left text needs no code.
 */
export const inspectorStyles = css`
  :host {
    flex: 0 0 auto;
    /* The room opens from nothing: no minimum while it reveals. */
    min-inline-size: 0;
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

  /* Compact: the overlay. */
  :host(:state(size-class-horizontal-compact)) {
    position: fixed;
    inset-inline: 0;
    inset-block-end: 0;
    inline-size: auto;
    /* A fixed box measures against the viewport: the height of a large sheet. */
    max-block-size: calc(100% - var(--glass-space-sheet-large-top));
    border-start-start-radius: var(--glass-radius-sheet);
    border-start-end-radius: var(--glass-radius-sheet);
    background: var(--glass-color-sheet-opaque);
    box-shadow: var(--glass-shadow-sheet);
    overflow: clip;
    z-index: 1;
  }
  :host(:state(size-class-horizontal-compact)) [part='base'] {
    inline-size: auto;
    block-size: auto;
    max-block-size: inherit;
    /* The overlay is as high as its content, up to the large sheet: longer content scrolls. */
    overflow: auto;
    overscroll-behavior: contain;
    border-inline-start: 0;
  }
  :host(:state(size-class-horizontal-compact)) [part='divider'] {
    display: none;
  }
  @media (forced-colors: active) {
    [part='base'] {
      border-inline-start-color: CanvasText;
    }
  }
`;
