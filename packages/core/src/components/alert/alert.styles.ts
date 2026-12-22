import { css } from 'lit';

/**
 * Styles of `glass-alert` (S12). Every value is a token (`--glass-alert-*`, `--glass-space-alert`, `--glass-size-alert-width`,
 * `--glass-radius-alert`, the font tokens). iOS and macOS differ in token values only, except two rules: the macOS icon row and the
 * scrim colour, which follow the custom states `platform-ios` and `platform-macos`.
 *
 * The dialog is a transparent box in the middle of the window, as wide as the alert and as tall as its content. The glass surface is its
 * body. The text block is the only part that scrolls, when the window is too small for the alert.
 */
export const alertStyles = css`
  /* The scrim: the iOS alert dim, the default scrim on macOS (the property is read by the backdrop of the modal styles). */
  :host(:state(platform-ios)) dialog[part='dialog'] {
    --glass-modal-scrim: var(--glass-color-alert-scrim);
  }

  dialog[part='dialog'] {
    --_from-scale: var(--glass-alert-from-scale);
    position: fixed;
    inset: 0;
    margin: auto;
    inline-size: min(var(--glass-size-alert-width), calc(100% - 2 * var(--glass-alert-margin)));
    block-size: fit-content;
    max-block-size: calc(100% - 2 * var(--glass-alert-margin));
    border-radius: var(--glass-radius-alert);
    overflow: visible;
    outline: none;
    -webkit-tap-highlight-color: transparent;
    /* Enter: it settles from a little larger while it fades in. Exit: it fades only (the scale stays). */
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      scale var(--glass-motion-snappy-duration) var(--glass-motion-snappy-easing);
  }
  dialog[part='dialog'][open] {
    display: flex;
    flex-direction: column;
  }
  dialog[part='dialog']:is(:modal, [data-glass-modal]) {
    scale: 1;
  }
  @starting-style {
    dialog[part='dialog']:is(:modal, [data-glass-modal]) {
      scale: var(--_from-scale);
    }
  }
  /* Reduce Motion: the fade stays, the scale goes. Motion none: nothing moves. */
  :host(:state(motion-reduced)) dialog[part='dialog'],
  :host(:state(motion-none)) dialog[part='dialog'] {
    --_from-scale: 1;
  }
  /* The motion rules of the modal styles come first; these are the same rules with the alert's own transitions, so they go last. */
  dialog[part='dialog'][data-glass-motion='none'],
  dialog[part='dialog'][data-glass-instant] {
    transition: none;
  }

  .surface {
    display: flex;
    flex-direction: column;
    flex: 0 1 auto;
    min-block-size: 0;
  }
  .surface::part(content) {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-block-size: 0;
  }

  .body {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-block-size: 0;
    gap: var(--glass-alert-gap);
    padding-block: var(--glass-alert-padding-top) var(--glass-space-alert);
    padding-inline: var(--glass-space-alert);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    text-align: center;
  }
  .body [hidden] {
    display: none;
  }

  /* The icon row: macOS only (an iOS alert has no icon). */
  .icon {
    display: none;
    flex: none;
    align-items: center;
    justify-content: center;
    block-size: var(--glass-alert-icon-size);
  }
  :host(:state(platform-macos)) .icon:not([hidden]) {
    display: flex;
  }
  ::slotted([slot='icon']) {
    max-inline-size: var(--glass-alert-icon-size);
    max-block-size: var(--glass-alert-icon-size);
  }

  .text {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    flex: 0 1 auto;
    min-block-size: 0;
    /* The whole text block scrolls (heading and message), so a long heading cannot run over the buttons. */
    overflow-y: auto;
    overscroll-behavior: contain;
    gap: var(--glass-alert-text-gap);
    padding-block: var(--glass-alert-text-padding-top) var(--glass-alert-text-padding-bottom);
    padding-inline: var(--glass-alert-text-padding-inline);
  }
  .heading {
    flex: none;
    font-size: var(--glass-font-headline-size);
    line-height: var(--glass-font-headline-line-height);
    font-weight: var(--glass-font-headline-weight);
    letter-spacing: var(--glass-font-headline-tracking);
    overflow-wrap: anywhere;
  }
  .message {
    flex: none;
    font-size: var(--glass-alert-message-font-size);
    line-height: var(--glass-alert-message-line-height);
    font-weight: var(--glass-alert-message-font-weight);
    letter-spacing: var(--glass-alert-message-tracking);
    overflow-wrap: anywhere;
  }

  /* The buttons: side by side in equal cells, or stacked (custom state "stacked"). The cancel button leads when side by side and is last when stacked. */
  .buttons {
    display: flex;
    flex-direction: row;
    flex: none;
    gap: var(--glass-alert-button-gap);
  }
  :host(:state(stacked)) .buttons {
    flex-direction: column;
  }
  ::slotted(*) {
    flex: 1 1 0;
    min-inline-size: 0;
  }
  :host(:state(stacked)) ::slotted(*) {
    flex: none;
  }
  ::slotted([button-role='cancel']) {
    order: -1;
  }
  :host(:state(stacked)) ::slotted([button-role='cancel']) {
    order: 1;
  }

  /* A glass-button here has the alert's height, a capsule shape and, on iOS, the headline label. The tokens reach the button through the slot. */
  ::slotted(glass-button) {
    --glass-size-control-height: var(--glass-alert-button-height);
    --glass-radius-control: var(--glass-radius-capsule);
  }
  :host(:state(platform-ios)) ::slotted(glass-button) {
    --glass-font-button-label-size: var(--glass-font-headline-size);
    --glass-font-button-label-line-height: var(--glass-font-headline-line-height);
    --glass-font-button-label-weight: var(--glass-font-headline-weight);
    --glass-font-button-label-tracking: var(--glass-font-headline-tracking);
  }
  /* A native button gets a plain capsule on the same grid. */
  ::slotted(button) {
    box-sizing: border-box;
    min-block-size: var(--glass-alert-button-height);
    margin: 0;
    padding-block: 0;
    padding-inline: var(--glass-space-button-inline);
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-fill-tertiary);
    color: var(--glass-color-accent-text);
    font: inherit;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  ::slotted(button[button-role='primary']) {
    background: var(--glass-color-accent-solid);
    color: var(--glass-color-background);
  }

  /* The clear level draws a dark dim (G8b-d), and the surface turns the label tokens light for it (G24b-t); the buttons inherit them through the slot.
     In light mode the other buttons (not primary) take the same light label as the heading and the message (D: S12-r), not the dark-blue and
     dark-red text shades. In dark mode they keep the accent and red text shades. Their fills are light-dark() tokens, so they resolve as in dark
     mode while the dim is drawn. A primary button keeps its filled look. Not under Reduce Transparency or Increase Contrast: \`glass-dimmed\` is off there.
     The scheme is read here, before the buttons switch theirs to dark: \`color\` of the row is the light label in light mode and an empty colour
     (\`none\` in every channel) in dark mode. A button mixes it over its own text shade, and an empty colour takes the channels of the shade. */
  .surface:state(glass-dimmed) .buttons {
    /* glass-allow-value: the empty colour (no channel) is the dark-mode side of a scheme switch, not a colour; it is never drawn */
    color:light-dark(var(--glass-color-label), rgb(none none none / none));
    --_accent-text: var(--glass-color-accent-text);
    --_red-text: var(--glass-color-red-text);
  }
  .surface:state(glass-dimmed) ::slotted(:is(glass-button, button):not([button-role='primary'])) {
    color-scheme: dark;
    --glass-color-accent-text: color-mix(in srgb, currentcolor 100%, var(--_accent-text));
    --glass-color-red-text: color-mix(in srgb, currentcolor 100%, var(--_red-text));
  }

  /* Forced colours: system colours and a line around the alert. */
  @media (forced-colors: active) {
    dialog[part='dialog'] {
      /* The box only: the property is inherited, so the content gets it back below and keeps the system colours. */
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      border: var(--glass-width-stroke) solid CanvasText;
    }
    .body {
      forced-color-adjust: auto;
      color: CanvasText;
    }
    ::slotted(button) {
      background: ButtonFace;
      color: ButtonText;
      border: var(--glass-width-stroke) solid ButtonText;
    }
  }
`;
