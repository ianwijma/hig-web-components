import { css } from 'lit';

/**
 * Styles of `glass-separator`. The line is a border of the `<hr>`, not a background, so forced colours keep it (the
 * browser turns the border colour into `CanvasText`). Only logical properties are used, so right-to-left text needs no code.
 */
export const separatorStyles = css`
  :host {
    --_glass-separator-color: var(--glass-separator-color, var(--glass-color-separator));
    --_glass-separator-inset: var(--glass-separator-inset, var(--glass-space-content));
    display: block;
    box-sizing: border-box;
  }
  :host([hidden]) {
    display: none;
  }
  /* Increase Contrast and Reduce Transparency: the tertiary label colour (S04-a). */
  :host(:state(more-contrast)),
  :host(:state(reduced-transparency)) {
    --_glass-separator-color: var(--glass-separator-color, var(--glass-color-label-tertiary));
  }
  hr {
    display: block;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0;
    border-block-start: var(--glass-width-separator) solid var(--_glass-separator-color);
    background: none;
    color: inherit;
    overflow: visible;
  }
  /* Inset: space on the leading and/or trailing side (the block sides when vertical). */
  :host([inset='leading']) hr,
  :host([inset='both']) hr {
    margin-inline-start: var(--_glass-separator-inset);
  }
  :host([inset='trailing']) hr,
  :host([inset='both']) hr {
    margin-inline-end: var(--_glass-separator-inset);
  }
  /* Vertical: fills the height of a flex row. */
  :host([orientation='vertical']) {
    display: flex;
    flex-direction: column;
    align-self: stretch;
    inline-size: fit-content;
  }
  :host([orientation='vertical']) hr {
    flex: 1 1 auto;
    inline-size: 0;
    border-block-start: 0;
    border-inline-start: var(--glass-width-separator) solid var(--_glass-separator-color);
  }
  :host([orientation='vertical'][inset='leading']) hr,
  :host([orientation='vertical'][inset='both']) hr {
    margin-inline-start: 0;
    margin-block-start: var(--_glass-separator-inset);
  }
  :host([orientation='vertical'][inset='trailing']) hr,
  :host([orientation='vertical'][inset='both']) hr {
    margin-inline-end: 0;
    margin-block-end: var(--_glass-separator-inset);
  }
`;
