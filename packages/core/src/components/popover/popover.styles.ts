import { css } from 'lit';

/**
 * Styles of `glass-popover` on top of the base styles (layer, panel, sheet). The content is slotted into the body,
 * which is a plain block: the padding comes from `--glass-popover-padding`, the width from
 * `--glass-popover-max-inline-size`.
 */
export const popoverComponentStyles = css`
  :host {
    /* The popover is as wide as its content, up to the maximum. */
    inline-size: max-content;
    min-inline-size: 0;
  }
  .body {
    display: block;
    overflow-wrap: anywhere;
  }
`;
