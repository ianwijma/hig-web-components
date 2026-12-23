import { css } from 'lit';

/**
 * Styles of `glass-keyboard-accessory`: a glass capsule in the top layer, across the window, with a margin to the keyboard and to
 * the sides (or the safe area of a phone on its side). `--_inset` is the height of the keyboard; the component writes it.
 */
export const keyboardAccessoryStyles = css`
  /* The host takes no room: the bar is in the top layer. */
  :host {
    display: contents;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    font-weight: var(--glass-font-body-weight);
    letter-spacing: var(--glass-font-body-tracking);
  }
  :host([hidden]) {
    display: none;
  }

  .bar {
    --_side: max(var(--glass-space-keyboard-accessory-margin), var(--glass-space-safe-area-left), var(--glass-space-safe-area-right));
    position: fixed;
    inset: auto 0 var(--_inset, 0) 0;
    box-sizing: border-box;
    inline-size: auto;
    block-size: auto;
    max-inline-size: none;
    max-block-size: none;
    margin-block: 0 var(--glass-space-keyboard-accessory-margin);
    margin-inline: var(--_side);
    padding: 0;
    border: 0;
    overflow: visible;
    background: transparent;
    color: inherit;
  }

  .items {
    display: flex;
    align-items: center;
    gap: var(--glass-space-keyboard-accessory-gap);
    box-sizing: border-box;
    min-block-size: var(--glass-size-keyboard-accessory-height);
    padding-inline: var(--glass-space-keyboard-accessory-inline);
  }
  .trailing {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--glass-space-keyboard-accessory-gap);
    margin-inline-start: auto;
  }
  /* Wide content shrinks instead of pushing the trailing controls out of the bar. */
  ::slotted(*) {
    min-inline-size: 0;
  }
  /* Plain text has no padding of its own, as a button has, and would touch the round end of the bar. */
  ::slotted(:is(span, p, label, output)) {
    margin: 0;
    padding-inline: var(--glass-space-keyboard-accessory-inline);
  }
  /* The clear level draws a dark dim (G8b-d): the button labels are light on it in both colour schemes, like all text on clear glass (G24b-t). */
  .surface:state(glass-dimmed) ::slotted(:is(glass-button, glass-icon-button):not([button-role='primary'])) {
    color-scheme: dark;
    --glass-color-accent-text: var(--glass-material-clear-label);
    --glass-color-red-text: var(--glass-material-clear-red-text);
  }

  @media (forced-colors: active) {
    .items {
      forced-color-adjust: none;
      border: var(--glass-width-field-ring) solid ButtonBorder;
      border-radius: var(--glass-radius-capsule);
      background: Canvas;
      color: CanvasText;
    }
  }
`;
