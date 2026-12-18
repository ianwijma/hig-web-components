import { css } from 'lit';

/**
 * Styles of `glass-tab-accessory`: a glass capsule that holds the slotted content. Above the bar it is a little lower than
 * the bar; inline (the bar is minimised) it is as high as the minimised bar and fills the room beside it.
 * Only logical properties are used.
 */
export const tabAccessoryStyles = css`
  :host {
    display: block;
    position: relative;
    box-sizing: border-box;
    min-inline-size: 0;
    border-radius: var(--glass-radius-capsule);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    font-weight: var(--glass-font-subheadline-weight);
    letter-spacing: var(--glass-font-subheadline-tracking);
  }
  :host([hidden]) {
    display: none;
  }
  .surface {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .base {
    position: relative;
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-block-size: var(--glass-size-tab-accessory-height);
    padding-inline: var(--glass-space-tab-bar-padding);
    border-radius: inherit;
    overflow: hidden;
  }
  :host(:state(inline)) .base {
    min-block-size: var(--glass-size-tab-bar-height);
  }
  /* Slotted content may be wide: it never pushes the capsule out of the bar. */
  ::slotted(*) {
    min-inline-size: 0;
    max-inline-size: 100%;
  }
  @media (forced-colors: active) {
    :host {
      forced-color-adjust: none;
    }
    .surface {
      display: none;
    }
    .base {
      border: var(--glass-width-stroke) solid ButtonText;
      background: ButtonFace;
      color: ButtonText;
    }
  }
`;
