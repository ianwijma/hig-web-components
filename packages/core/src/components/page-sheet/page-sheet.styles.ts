import { css } from 'lit';

/**
 * Styles of `glass-page-sheet` (S20) on top of the sheet's own. The look of the compact width is the sheet's. Only the centred card
 * of the regular width has its size here: a width that is clamped to the window minus the gap of the large detent on each side, and a
 * height that fills the window minus that gap above and below (`.card-size` is the ruler the sheet reads the height from).
 */
export const pageSheetStyles = css`
  :host(:state(centred)) dialog[part='dialog'] {
    inline-size: var(--glass-page-sheet-inline-size, var(--glass-size-page-sheet-inline-size));
    max-inline-size: calc(100% - 2 * var(--glass-space-sheet-large-top));
  }
  /* No block size asked: the card fills the window (the sheet clamps it). */
  .card-size {
    block-size: var(--glass-page-sheet-block-size, auto);
  }
`;
