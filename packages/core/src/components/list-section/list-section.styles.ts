import { css } from 'lit';

/**
 * Styles of `glass-list-section`. The look comes from private custom properties the list sets (`--_glass-list-*`): the
 * box (fill, radius, inset, border), the header text and whether the header sticks. A section outside a list uses
 * the fallbacks. Only logical properties are used, so right-to-left text needs no code.
 */
export const listSectionStyles = css`
  :host {
    display: block;
    box-sizing: border-box;
    padding-inline: var(--_glass-list-box-inset, 0);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }
  :host([hidden]) {
    display: none;
  }
  :host(:not(:last-of-type)) {
    margin-block-end: var(--_glass-list-section-gap, 0);
  }
  /* Sticks to the top of the scroller while the section is on screen (plain lists), and scrolls away otherwise. */
  .header {
    position: var(--_glass-list-header-position, static);
    inset-block-start: 0;
    z-index: 1;
    background-color: var(--_glass-list-header-bg, transparent);
  }
  ::slotted([slot='header']),
  ::slotted([slot='footer']) {
    display: block;
    box-sizing: border-box;
    padding-block: var(--glass-space-row-block);
    padding-inline: var(--glass-space-row-inline);
  }
  ::slotted([slot='header']) {
    color: var(--_glass-list-header-color, var(--glass-color-label-secondary));
    font-size: var(--_glass-list-header-size, var(--glass-font-footnote-size));
    line-height: var(--_glass-list-header-line-height, var(--glass-font-footnote-line-height));
    font-weight: var(--_glass-list-header-weight, var(--glass-font-footnote-weight));
    letter-spacing: var(--_glass-list-header-tracking, var(--glass-font-footnote-tracking));
    text-transform: var(--glass-list-header-text-transform, var(--_glass-list-header-transform, none));
  }
  ::slotted([slot='footer']) {
    color: var(--glass-color-label-secondary);
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    letter-spacing: var(--glass-font-footnote-tracking);
  }
  /* The last row of the section has no line under it. */
  ::slotted(glass-list-row:last-of-type) {
    --_glass-row-sep-main: 0;
    --_glass-row-sep-row: 0;
  }
  .rows {
    box-sizing: border-box;
    overflow: hidden;
    background-color: var(--_glass-list-box-bg, transparent);
    border: var(--_glass-list-box-border, 0) solid var(--glass-color-label-tertiary);
    border-radius: var(--_glass-list-box-radius, 0);
  }
`;
