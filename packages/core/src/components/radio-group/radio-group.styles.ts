import { css } from 'lit';

/**
 * Styles of `glass-radio-group`: a fieldset with no browser border, a legend above, and the radios in a column or a row.
 * Positions are logical, so right-to-left needs no extra rule.
 */
export const radioGroupStyles = css`
  :host {
    display: block;
    --_gap: calc(var(--glass-size-toggle-label-gap) * 2);
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  .base {
    box-sizing: border-box;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .legend {
    padding: 0;
    margin-block-end: var(--_gap);
    /* The primary label colour: the secondary one is below 4.5:1 on the page background (axe color-contrast). */
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    font-weight: var(--glass-font-body-weight);
    letter-spacing: var(--glass-font-body-tracking);
  }
  .legend[hidden] {
    display: none;
  }
  .items {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--_gap);
  }
  :host(:state(horizontal)) .items {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    column-gap: calc(var(--_gap) * 2);
  }
  @media (forced-colors: active) {
    .legend {
      color: CanvasText;
    }
  }
`;
