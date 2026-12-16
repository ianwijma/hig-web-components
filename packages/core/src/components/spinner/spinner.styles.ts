import { css } from 'lit';

/**
 * Styles of `glass-spinner`. The box is `--glass-size-spinner` (iOS 14 / 20 / 35, macOS 16 / 24 / 32, G24b-q).
 * The eight ticks sit on a circle. They are turned by a static `rotate`: only their opacity is animated.
 * The rotation is physical on purpose: the spinner turns clockwise in right-to-left text too.
 */
export const spinnerStyles = css`
  :host {
    --_glass-spinner-size: var(--glass-size-spinner);
    --_glass-spinner-tick-width: calc(var(--_glass-spinner-size) * var(--glass-size-spinner-tick-width-ratio));
    --_glass-spinner-tick-length: calc(var(--_glass-spinner-size) * var(--glass-size-spinner-tick-length-ratio));
    display: inline-block;
    box-sizing: border-box;
    inline-size: var(--_glass-spinner-size);
    block-size: var(--_glass-spinner-size);
    flex: none;
    vertical-align: middle;
    color: var(--glass-color-label-secondary);
  }
  :host([hidden]) {
    display: none;
  }
  /* Increase Contrast: the primary label colour. */
  :host(:state(more-contrast)) {
    color: var(--glass-color-label);
  }
  .base {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
  .tick {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: calc(50% - var(--_glass-spinner-tick-width) / 2);
    inline-size: var(--_glass-spinner-tick-width);
    block-size: var(--_glass-spinner-tick-length);
    border-radius: calc(var(--_glass-spinner-tick-width) / 2);
    background: currentColor;
    /* The centre of the box, seen from the tick. */
    transform-origin: 50% calc(var(--_glass-spinner-size) / 2);
    transform: rotate(calc(var(--_glass-spinner-tick-index) * 45deg));
  }
  .tick:nth-child(1) { --_glass-spinner-tick-index: 0; }
  .tick:nth-child(2) { --_glass-spinner-tick-index: 1; }
  .tick:nth-child(3) { --_glass-spinner-tick-index: 2; }
  .tick:nth-child(4) { --_glass-spinner-tick-index: 3; }
  .tick:nth-child(5) { --_glass-spinner-tick-index: 4; }
  .tick:nth-child(6) { --_glass-spinner-tick-index: 5; }
  .tick:nth-child(7) { --_glass-spinner-tick-index: 6; }
  .tick:nth-child(8) { --_glass-spinner-tick-index: 7; }
  @media (forced-colors: active) {
    :host {
      forced-color-adjust: none;
      color: CanvasText;
    }
  }
`;
