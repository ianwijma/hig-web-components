import { css } from 'lit';

/**
 * Styles of `glass-split-view` (S36). A flex row: the panes keep the order of the source, every pane but the last has its
 * own width and the last one fills the rest (the panes say so in their own styles). In compact width the view shows one
 * pane at full width; the other panes are `display: none` (the view sets a data attribute on them) and the inspector is an
 * overlay inside the view (the view is `position: relative`, and its `overflow` cuts the overlay at the edge of the view while it
 * slides). Only logical properties are used, so right-to-left text needs no code.
 */
export const splitViewStyles = css`
  :host {
    display: flex;
    flex-direction: row;
    /* The containing block of the compact inspector overlay. */
    position: relative;
    align-items: stretch;
    box-sizing: border-box;
    min-inline-size: 0;
    /* The pane that enters slides in from the side: the view cuts it off. */
    overflow: clip;
    color: var(--glass-color-label);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  slot {
    display: contents;
  }
`;
