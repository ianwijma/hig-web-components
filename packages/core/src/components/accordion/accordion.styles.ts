import { css } from 'lit';

/**
 * Styles of `glass-accordion` (S18). A block of stacked disclosure groups with a separator line between neighbours. The
 * line is a border on the slotted groups (the groups are light DOM children, so a `glass-separator` cannot sit between
 * them in this shadow root), drawn with the separator tokens. It has no background of its own.
 */
export const accordionStyles = css`
  :host {
    --_glass-accordion-line: var(--glass-separator-color, var(--glass-color-separator));
    display: block;
    box-sizing: border-box;
  }
  :host([hidden]) {
    display: none;
  }
  /* Increase Contrast and Reduce Transparency: the tertiary label colour, like glass-separator (S04-a). */
  :host(:state(more-contrast)),
  :host(:state(reduced-transparency)) {
    --_glass-accordion-line: var(--glass-separator-color, var(--glass-color-label-tertiary));
  }
  ::slotted(*:not(:first-child)) {
    border-block-start: var(--glass-width-separator) solid var(--_glass-accordion-line);
  }
`;
