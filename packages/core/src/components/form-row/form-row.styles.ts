import { css } from 'lit';

/**
 * Styles of `glass-form-row`, added to the styles of the list row (they share `.row`, `.leading`, `.main`, the line under the
 * row and the platform sizes). The main part is a column: the line of the label and the control, then the help and the error.
 * The line is a wrapping flex row: the label takes the inline start, the control the inline end, and when they do not fit side
 * by side the control goes under the label. Only logical properties and tokens are used, so right-to-left text needs no code.
 */
export const formRowStyles = css`
  /*
   * The help text and the value of a native control are secondary text. Apple's secondary grey is 3.28:1 on the grouped
   * background in light mode (S13-i), and here the text is the app's own (an input, a help line), so it takes a stronger mix of
   * the label colour instead of an axe exception.
   */
  :host {
    --_glass-form-row-secondary: color-mix(in srgb, var(--glass-color-label) 70%, transparent);
  }
  .main {
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
  }
  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--glass-space-row-gap);
    min-inline-size: 0;
  }
  .label {
    flex: 1 1 0;
    min-inline-size: 40%;
    overflow-wrap: anywhere;
  }
  .control {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: flex-end;
    min-inline-size: min-content;
    max-inline-size: 100%;
    color: var(--_glass-form-row-secondary);
  }
  .control ::slotted(*) {
    min-inline-size: 0;
    max-inline-size: 100%;
    box-sizing: border-box;
  }
  .control ::slotted(:is(input, select, textarea)) {
    font: inherit;
    letter-spacing: inherit;
    color: inherit;
    text-align: end;
  }
  .help,
  .error {
    display: none;
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    letter-spacing: var(--glass-font-footnote-tracking);
    overflow-wrap: anywhere;
  }
  .help {
    color: var(--_glass-form-row-secondary);
  }
  .error {
    color: var(--glass-color-red-text);
  }
  :host(:state(has-help)) .help {
    display: block;
  }
  /* The error is drawn only while the row is invalid. It fades in (and out), also with Reduce Motion. */
  :host(:state(has-error):state(invalid)) .error {
    display: block;
    opacity: 1;
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      display var(--glass-motion-fade-duration) allow-discrete;
  }
  @starting-style {
    :host(:state(has-error):state(invalid)) .error {
      opacity: 0;
    }
  }
  /* The indicator of an invalid row: the line under it takes the system red. */
  :host(:state(invalid)) .main {
    border-block-end-color: var(--glass-color-red-text);
  }
  @media (forced-colors: active) {
    :host(:state(invalid)) .main {
      border-block-end-color: LinkText;
    }
    .error {
      color: CanvasText;
    }
  }
`;
