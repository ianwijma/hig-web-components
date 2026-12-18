import { css } from 'lit';

/**
 * Styles of `glass-inline-tip` on top of `tipLayoutStyles`. An opaque grey card (S09-c), no glass: the secondary
 * background colour, the medium radius. Increase Contrast and forced colours add a border.
 */
export const inlineTipStyles = css`
  :host {
    display: block;
    color: var(--glass-color-label);
  }
  /* The native hidden attribute is the visibility. A display on the host would override the user agent rule. */
  :host([hidden]) {
    display: none;
  }
  .base {
    box-sizing: border-box;
    border: var(--glass-width-stroke) solid transparent;
    border-radius: var(--glass-radius-medium);
    background: var(--glass-color-background-secondary);
  }
  :host(:state(more-contrast)) .base {
    border-color: var(--glass-color-label);
  }
  @media (forced-colors: active) {
    .base {
      /* glass-allow-value: a forced-colours border must stay visible, the hairline token can round to nothing */
      border: 1px solid CanvasText;
      background: Canvas;
    }
  }
`;
