import { css } from 'lit';

/**
 * Styles of `glass-refresh-control`.
 *
 * The host clips the pull: the `.pull` wrapper is moved down by the pull (the motion channel `y`, written by the component),
 * and the `.indicator` sits just above the content inside it, so it rides down with the content. The indicator box is one
 * refresh threshold high, so at rest while refreshing the spinner is centred in the room the content left free.
 */
export const refreshControlStyles = css`
  :host {
    display: block;
    position: relative;
    /* The indicator waits above the top edge and the content leaves below the bottom edge: both are clipped. */
    overflow: clip;
  }
  :host([hidden]) {
    display: none;
  }
  .pull {
    position: relative;
    display: block;
  }
  .indicator {
    position: absolute;
    inset-inline: 0;
    inset-block-end: 100%;
    block-size: var(--glass-size-refresh-threshold);
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    opacity: 0;
  }
  .content {
    display: block;
  }
`;
