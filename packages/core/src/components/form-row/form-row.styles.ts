import { css } from 'lit';

/**
 * Styles of `glass-form-row`, added to the styles of the list row (they share `.row`, `.leading`, `.main`, the line under the
 * row and the platform sizes). The main part is a column: the line of the label and the control, then the help and the error.
 * The line is a wrapping flex row: the label takes the inline start, the control the inline end, and when they do not fit side
 * by side the control goes under the label. Only logical properties and tokens are used, so right-to-left text needs no code.
 */
export const formRowStyles = css`
  /*
   * The help text and the value of a native control are secondary text, in Apple's secondary label colour like the subtitle and
   * the trailing text of a list row (S14-t). It is 3.28:1 on the grouped background in light mode (S13-i), so the help text has
   * the same axe exception as the secondary text of a list (tests/visual/support/axe.ts).
   */
  :host {
    --_glass-form-row-secondary: var(--glass-color-label-secondary);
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
    /*
     * The line under the row takes room from the padding, as in a list row: on macOS a control of 24px (a text input in
     * WebKit) plus the padding fills the whole row height, and the line would make the row 1px higher than the token.
     */
    margin-block: calc(var(--glass-width-separator) / -2);
  }
  .control ::slotted(*) {
    min-inline-size: 0;
    max-inline-size: 100%;
    box-sizing: border-box;
  }
  .control ::slotted(:is(input, select, textarea)) {
    font: inherit;
    letter-spacing: inherit;
    text-align: end;
  }
  /*
   * What the user types or picks is read as text, so it keeps the label colour (the secondary grey of the row, 3.28:1 in light mode,
   * would fail the contrast check there: the axe exception covers the help text only, S14-t). A select also paints its own field.
   */
  .control ::slotted(:is(input, select, textarea)) {
    color: var(--glass-color-label);
  }
  /*
   * Controls that take text fill the control area: a glass text field (an inline-flex box with no width of its own) and a native
   * text input would otherwise shrink to nothing. A switch, a stepper or a checkbox keeps its own size at the inline end. The
   * basis is the intrinsic width (a floor for the wrap of a narrow row); the area is shared with the label, so the control
   * grows to the rest.
   */
  .control ::slotted(
      :is(
          glass-text-field,
          glass-slider,
          select,
          textarea,
          input:not([type='checkbox'], [type='radio'], [type='button'], [type='submit'], [type='reset'], [type='image'], [type='color'], [type='file'], [type='hidden'])
        )
    ) {
    flex: 1 1 auto;
  }
  /* A number input without spin buttons: they reserve room at the inline end, so the value would not sit flush with it. */
  .control ::slotted(input[type='number']) {
    -moz-appearance: textfield;
    appearance: textfield;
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
  /*
   * The error is drawn only while the row is invalid. It fades in and out, also with Reduce Motion. The transition sits on the
   * closed state too: a transition takes its timing from the state it goes to, so the fade out (and the delay of \`display: none\`
   * until it ends) needs it here.
   */
  .error {
    color: var(--glass-color-red-text);
    opacity: 0;
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      display var(--glass-motion-fade-duration) allow-discrete;
  }
  :host(:state(has-help)) .help {
    display: block;
  }
  :host(:state(has-error):state(invalid)) .error {
    display: block;
    opacity: 1;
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
  /* The red line is the indicator, so it stays under the last row of a list too (the grey line of a valid last row does not). */
  :host(:state(invalid):state(last-visible)) {
    --_glass-row-sep-main: var(--glass-width-separator);
  }
  /* A list whose line runs under the whole row (macOS plain) draws the line on the row box, not under the main part. */
  :host(:state(invalid)) .row {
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
