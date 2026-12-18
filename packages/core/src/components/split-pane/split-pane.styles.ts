import { css } from 'lit';

/**
 * Styles of `glass-split-pane` (S36). The base draws the sizes; the pane adds the line on its trailing edge (the last
 * pane of a view and a stacked view have none) and puts the divider on that edge. Only logical properties are used, so
 * right-to-left text needs no code.
 */
export const splitPaneStyles = css`
  :host {
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }
  /* In compact width the split view shows one pane and hides the others. */
  :host([data-compact-hidden]) {
    display: none;
  }
  [part='base'] {
    border-inline-end: var(--glass-size-split-divider-width) solid var(--glass-color-separator);
  }
  :host(:state(flexible)) [part='base'],
  :host(:state(stacked)) [part='base'] {
    border-inline-end: 0;
  }
  [part='divider'] {
    /* Centred on the line, which is the last px inside the pane: the hit area reaches half of it past the line. */
    inset-inline-end: calc(var(--_glass-divider-hit) / -2 + var(--glass-size-split-divider-width) / 2);
  }
  @media (forced-colors: active) {
    [part='base'] {
      border-inline-end-color: CanvasText;
    }
  }
`;
