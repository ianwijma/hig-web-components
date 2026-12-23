import { css } from 'lit';

/**
 * Styles of `glass-action-sheet` (S21), next to the place and motion of `GlassAnchoredDialogBase` and the buttons of `choiceButtonStyles`.
 * The card is the kit's action sheet, which has the numbers of the alert, so it uses the alert tokens (`--glass-alert-*`).
 *
 * The text and the actions scroll together when the window is too low; the built-in cancel button stays in view below them. The side
 * padding is on the two boxes, not on the body, so a focus ring is not cut off by the scroller.
 */
export const actionSheetStyles = css`
  dialog[part='dialog'] {
    inline-size: min(var(--glass-size-alert-width), calc(100% - 2 * var(--_margin)));
    border-radius: var(--glass-radius-alert);
  }
  :host(:state(placement-bottom)) dialog[part='dialog'] {
    inline-size: min(var(--glass-size-action-sheet-max-inline-size), calc(100% - 2 * var(--_margin)));
  }

  .body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-block-size: 0;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    text-align: center;
  }
  .body [hidden] {
    display: none;
  }

  .scroll {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    flex: 0 1 auto;
    min-block-size: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    gap: var(--glass-alert-gap);
    border-radius: var(--glass-radius-alert);
    padding-block: var(--glass-alert-padding-top) var(--glass-space-alert);
    padding-inline: var(--glass-space-alert);
  }
  .scroll:has(+ .footer:not([hidden])) {
    padding-block-end: var(--glass-alert-button-gap);
  }
  .footer {
    flex: none;
    padding-block-end: var(--glass-space-alert);
    padding-inline: var(--glass-space-alert);
  }

  .text {
    display: flex;
    flex-direction: column;
    flex: none;
    gap: var(--glass-alert-text-gap);
    padding-block: var(--glass-alert-text-padding-top) var(--glass-alert-text-padding-bottom);
    padding-inline: var(--glass-alert-text-padding-inline);
  }
  .heading {
    font-size: var(--glass-font-headline-size);
    line-height: var(--glass-font-headline-line-height);
    font-weight: var(--glass-font-headline-weight);
    letter-spacing: var(--glass-font-headline-tracking);
    overflow-wrap: anywhere;
  }
  .message {
    font-size: var(--glass-alert-message-font-size);
    line-height: var(--glass-alert-message-line-height);
    font-weight: var(--glass-alert-message-font-weight);
    letter-spacing: var(--glass-alert-message-tracking);
    overflow-wrap: anywhere;
  }

  /* One column: the destructive action on top (HIG), a cancel button of the app at the bottom, the others between in their own order. */
  .buttons {
    display: flex;
    flex-direction: column;
    flex: none;
    gap: var(--glass-alert-button-gap);
  }
  ::slotted(*) {
    flex: none;
    min-inline-size: 0;
  }
  ::slotted([button-role='destructive']) {
    order: -1;
  }
  ::slotted([button-role='cancel']) {
    order: 1;
  }
`;
