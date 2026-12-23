import { css } from 'lit';

/**
 * Styles of `glass-full-screen-cover` (S20, C4-15). The dialog is the whole window: no radius, no shadow, no glass. Its background is the
 * system background colour token and its text the label colour, so light and dark follow the tokens. The scroll container (`content`)
 * holds the safe area as padding. Enter and exit are the `y` channel of the motion controller (a `translate` on the dialog), not a CSS
 * transition, so the opacity transition of the modal layer is switched off here (Reduce Motion fades through the controller).
 */
export const fullScreenCoverStyles = css`
  dialog[part='dialog'],
  dialog[part='dialog'][data-closing] {
    opacity: 1;
    transition: none;
  }
  @starting-style {
    dialog[part='dialog']:is(:modal, [data-glass-modal]) {
      opacity: 1;
    }
  }

  dialog[part='dialog'] {
    position: fixed;
    inset: 0;
    margin: 0;
    inline-size: 100%;
    block-size: 100%;
    border-radius: 0;
    box-shadow: none;
    overflow: hidden;
    outline: none;
    background: var(--glass-color-background);
    color: var(--glass-color-label);
    -webkit-tap-highlight-color: transparent;
  }
  /* The cover is opaque: nothing is dimmed behind it. The scrim token is not set: it would inherit into a sheet or alert opened from inside. */
  dialog[part='dialog']::backdrop {
    background: transparent;
    transition: none;
  }

  /* The content scrolls. The safe area is the padding (Apple: the content respects it). Each side can be overridden. */
  .content {
    box-sizing: border-box;
    block-size: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-block-start: var(--glass-full-screen-cover-padding-block-start, var(--glass-space-safe-area-top));
    /* glass-allow-value: 0px is the fallback of the keyboard inset hook before the cover writes it (a hook, not a token) */
    padding-block-end: calc(var(--glass-full-screen-cover-padding-block-end, var(--glass-space-safe-area-bottom)) + var(--glass-env-keyboard-inset, 0px));
    /* glass-allow-value: see above */
    scroll-padding-block-end: var(--glass-env-keyboard-inset, 0px);
    padding-inline-start: var(--glass-full-screen-cover-padding-inline-start, var(--glass-space-safe-area-left));
    padding-inline-end: var(--glass-full-screen-cover-padding-inline-end, var(--glass-space-safe-area-right));
  }
  :host(:dir(rtl)) .content {
    padding-inline-start: var(--glass-full-screen-cover-padding-inline-start, var(--glass-space-safe-area-right));
    padding-inline-end: var(--glass-full-screen-cover-padding-inline-end, var(--glass-space-safe-area-left));
  }

  /* Forced colours: system colours. */
  @media (forced-colors: active) {
    dialog[part='dialog'] {
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
    }
  }
`;
