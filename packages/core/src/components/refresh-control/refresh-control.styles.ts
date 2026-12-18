import { css } from 'lit';

/**
 * Styles of `glass-refresh-control`.
 *
 * The `.pull` wrapper is moved down by the pull (the motion channel `y`, written by the component), and the `.indicator` sits
 * just above the content inside it, so it rides down with the content. The indicator box is one refresh threshold high, so
 * at rest while refreshing the spinner is centred in the room the content left free.
 *
 * Clipping: the indicator clips itself at the top edge of the host (it waits above it). The host clips the content that is
 * pulled past its bottom edge, but with a margin, so the focus ring of the scroller (drawn outside its edge) shows. While
 * refreshing the host reserves one threshold at its bottom, so the content that rests lower stays fully reachable (with a
 * fixed block size on the host the scroller gets smaller by that room).
 */
export const refreshControlStyles = css`
  :host {
    display: block;
    position: relative;
    box-sizing: border-box;
    clip-path: inset(calc(var(--glass-width-focus-ring) * -2));
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(refreshing)) {
    padding-block-end: var(--glass-size-refresh-threshold);
  }
  .pull {
    position: relative;
    display: block;
    /* The pull distance for the indicator, which cannot read the (non-inherited) motion channel itself. */
    --_glass-refresh-pull: var(--glass-motion-y);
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
    /* The part above the top edge of the host is cut off: the indicator comes into view with the pull. */
    clip-path: inset(calc(var(--glass-size-refresh-threshold) - min(var(--glass-size-refresh-threshold), var(--_glass-refresh-pull))) 0 0 0);
  }
  .content {
    display: block;
  }
`;
