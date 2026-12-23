import { css } from 'lit';

/**
 * Styles of `glass-form-sheet` (S20) on top of the sheet's own. The look of the compact width is the sheet's. Only the centred card
 * of the regular width has its size here: 540 by 620, clamped to the window minus the gap of the large detent (`.card-size` is the
 * ruler the sheet reads the height from; the width is clamped by the max size).
 */
export const formSheetStyles = css`
  :host(:state(centred)) dialog[part='dialog'] {
    inline-size: var(--glass-form-sheet-inline-size, var(--glass-size-form-sheet-inline-size));
    max-inline-size: calc(100% - 2 * var(--glass-space-sheet-large-top));
  }
  .card-size {
    block-size: var(--glass-form-sheet-block-size, var(--glass-size-form-sheet-block-size));
  }
`;
