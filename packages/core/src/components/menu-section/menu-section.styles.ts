import { css } from 'lit';

/**
 * Styles of `glass-menu-section`. A line sits above every section that is not the first child of its menu (the line is
 * drawn by the section, so there is none before the first section or after the last). The title is small, grey text.
 * The `small` and `medium` layouts (iOS) put the items in a row.
 */
export const menuSectionStyles = css`
  :host {
    display: block;
    box-sizing: border-box;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }
  :host([hidden]) {
    display: none;
  }
  .separator {
    display: none;
    box-sizing: border-box;
    block-size: calc(2 * var(--glass-space-menu-separator-block) + var(--glass-width-separator));
    padding-block: var(--glass-space-menu-separator-block);
    padding-inline: var(--glass-space-menu-separator-inline);
  }
  .separator::before {
    content: '';
    display: block;
    block-size: var(--glass-width-separator);
    background-color: var(--glass-color-separator);
  }
  :host(:not(:first-child)) .separator:not(.separator-after) {
    display: block;
  }
  /* A loose item right after the section: the line below it (a following section draws its own line above). */
  :host(:state(before-item)) .separator-after {
    display: block;
  }
  .title {
    display: none;
    padding-block: var(--glass-space-menu-title-top) var(--glass-space-menu-title-bottom);
    padding-inline-start: var(--glass-space-menu-title-inline);
    padding-inline-end: var(--glass-space-menu-item-end);
    color: var(--glass-color-label-secondary);
    font-size: var(--glass-menu-title-font-size);
    line-height: var(--glass-menu-title-line-height);
    font-weight: var(--glass-menu-title-font-weight);
    letter-spacing: var(--glass-font-footnote-tracking);
    user-select: none;
    -webkit-user-select: none;
  }
  :host(:state(has-title)) .title {
    display: block;
  }
  :host(:state(tile-small)) .items,
  :host(:state(tile-medium)) .items {
    display: flex;
    align-items: stretch;
    gap: var(--glass-space-menu-group-gap);
    /* The menu pads its content by menu-inline (16); the kit row has 10, so the row reaches out by the difference. */
    margin-inline: calc(var(--glass-space-menu-group-inline) - var(--glass-space-menu-inline));
  }
  @media (forced-colors: active) {
    .separator::before {
      background-color: CanvasText;
    }
  }
`;
