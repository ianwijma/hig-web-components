import { css } from 'lit';

/**
 * Layout styles shared by `glass-checkbox` and `glass-radio` (S07): the mark box, the transparent input on top of it and the
 * trailing label (S07-g). The component sets `--_size` (the box or circle), `--_radius` and draws its own `.box`.
 *
 * The input is transparent and covers the box (and on touch the hit target around it). The label is a native `<label for>` in the
 * shadow root, so a click on its text toggles the input once. It takes no room until the default slot holds something (`has-label`).
 */
export const toggleLayoutStyles = css`
  :host {
    display: inline-flex;
    align-items: center;
    position: relative;
    box-sizing: border-box;
    vertical-align: middle;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  .base {
    position: relative;
    display: block;
    flex: none;
    box-sizing: border-box;
    inline-size: var(--_size);
    block-size: var(--_size);
    border-radius: var(--_radius);
  }
  .box {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border-radius: var(--_radius);
    pointer-events: none;
  }
  /* The input takes pointer, focus and label clicks. Its own look is gone; the focus ring follows the box corners. */
  .control {
    appearance: none;
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--_radius);
    background: transparent;
    cursor: pointer;
  }
  :host(:state(disabled)) .control {
    cursor: default;
  }
  /* Touch: the input grows to the hit target around the box. The box keeps its size. */
  @media (pointer: coarse) {
    /* Centred on the box in both axes: with inset 0 and auto margins a box wider than its container is not centred. */
    .control {
      inset: auto;
      inset-inline-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      inset-block-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      margin: 0;
      inline-size: max(100%, var(--glass-size-hit-target));
      block-size: max(100%, var(--glass-size-hit-target));
    }
  }
  .label {
    display: none;
    margin-inline-start: var(--glass-size-toggle-label-gap);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    font-weight: var(--glass-font-body-weight);
    letter-spacing: var(--glass-font-body-tracking);
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
  }
  :host(:state(has-label)) .label {
    display: block;
  }
  @media (forced-colors: active) {
    .label {
      color: CanvasText;
    }
    :host(:state(disabled)) .label {
      color: GrayText;
    }
  }
`;
