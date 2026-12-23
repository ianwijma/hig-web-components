import { css } from 'lit';

/**
 * Styles of `glass-sheet` (S11). Every value is a token (`--glass-*-sheet-*`) or follows from the two motion channels the sheet writes
 * on the dialog, in px without a unit: `--glass-sheet-height` (the box height) and `--glass-sheet-offset` (the pull below the
 * smallest detent). `--glass-sheet-fill` (0 to 1) is derived from the height between the second largest detent and the largest
 * (`--glass-sheet-fill-from` and `-to`, written by the sheet): it drives the opaque overlay, the floating inset and the corners, so
 * the three follow the finger and the spring with no extra writes and look the same in every renderer.
 *
 * The dialog has a transform for the pull and the motion controller's `translate` for enter and exit. Both are written on the
 * dialog, the glass surface is its child and moves with it.
 */
export const sheetStyles = css`
  /* The slide of enter and exit is the spring of the controller, not the opacity fade of the modal layer. Reduce Motion fades through the controller. */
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
    --glass-sheet-fill: clamp(
      0,
      calc(
        (var(--glass-sheet-height, 0) - var(--glass-sheet-fill-from, 9007199254740990)) /
          (var(--glass-sheet-fill-to, 9007199254740991) - var(--glass-sheet-fill-from, 9007199254740990))
      ),
      1
    );
    /* The gap to the sides and the bottom at a partial detent; none at the largest. */
    --_inset: calc(var(--glass-space-sheet-inset) * (1 - var(--glass-sheet-fill)));
    position: fixed;
    /* glass-allow-value: 0px is the fallback of the keyboard inset hook before a sheet writes it (a hook, not a token) */
    inset: auto 0 calc(var(--glass-env-keyboard-inset, 0px) + var(--_inset)) 0;
    margin: 0 auto;
    inline-size: calc(100% - 2 * var(--_inset));
    max-inline-size: var(--glass-sheet-max-inline-size, var(--glass-size-sheet-max-inline-size));
    /* glass-allow-value: the motion channels are plain numbers (px); 1px only gives them their unit */
    block-size: calc(var(--glass-sheet-height, 0) * 1px);
    /* glass-allow-value: unit of the offset channel, see above */
    transform: translateY(calc(var(--glass-sheet-offset, 0) * 1px));
    border-radius: var(--glass-radius-sheet);
    box-shadow: var(--glass-shadow-sheet);
    /* The browser gives a \`<dialog>\` its own text colour, which stays dark on a page that declares no \`color-scheme\`. */
    color: var(--glass-color-label);
    overflow: visible;
    outline: none;
    /* The sheet decides what a vertical drag does (see ScrollHandoff): the browser may pan in both axes until it says drag. */
    touch-action: pan-x pan-y;
    -webkit-tap-highlight-color: transparent;
  }

  /*
   * The scrim of an \`undimmed-detent\` sheet fades in with the height, from the undimmed detent to the next one above it
   * (written by the sheet as --glass-sheet-scrim-from and -to). Without them it is whole at once. The scrim follows the finger
   * and the spring, so it has no transition of its own then.
   */
  dialog[part='dialog'] {
    --glass-sheet-scrim: clamp(
      0,
      calc(
        (var(--glass-sheet-height, 0) - var(--glass-sheet-scrim-from, -1)) / (var(--glass-sheet-scrim-to, 0) - var(--glass-sheet-scrim-from, -1))
      ),
      1
    );
  }
  dialog[part='dialog']:is(:modal, [data-glass-modal])::backdrop {
    opacity: var(--glass-sheet-scrim, 1);
  }
  dialog[part='dialog'][data-closing]::backdrop {
    opacity: 0;
  }
  :host([undimmed-detent]:not([undimmed-detent=''])) dialog[part='dialog']::backdrop {
    transition: none;
  }

  /* The body. At the largest detent it reaches past the bottom edge by the radius, so the bottom corners are off-screen. */
  .surface {
    position: absolute;
    inset-block: 0 calc(var(--glass-radius-sheet) * var(--glass-sheet-fill) * -1);
    inset-inline: 0;
  }
  .surface::part(content) {
    block-size: 100%;
  }

  /* System background colour, from nothing at the second largest detent to solid at the largest. */
  .opaque {
    position: absolute;
    inset: 0;
    /* Not \`inherit\`: the slot between the surface and this layer does not pass its radius on. */
    border-radius: var(--glass-radius-sheet);
    background: var(--glass-color-sheet-opaque);
    opacity: var(--glass-sheet-fill);
    pointer-events: none;
  }

  /* \`large-glass="frosted"\`: the tint and blur of the frosted level over the glass, by the same fill. */
  :host([large-glass='frosted']) .opaque {
    background: var(--glass-material-frosted-tint);
    -webkit-backdrop-filter: blur(var(--glass-material-frosted-blur));
    backdrop-filter: blur(var(--glass-material-frosted-blur));
  }
  :host([large-glass='frosted']:state(more-contrast)) .opaque {
    background: var(--glass-material-frosted-tint-contrast);
  }
  /* \`large-glass="same"\`: no overlay. */
  :host([large-glass='same']) .opaque {
    display: none;
  }

  /*
   * \`glass-level="clear"\` turns the text light for its dark dim layer (G24b-t). The overlay above covers that layer, so the text takes
   * the normal colours again once the overlay is more than half there (\`large-glass="same"\` has no overlay and keeps the light text).
   * The colours are read here, above the surface that replaces them.
   */
  dialog[part='dialog'] {
    --_label: var(--glass-color-label);
    --_label-secondary: var(--glass-color-label-secondary);
    --_label-tertiary: var(--glass-color-label-tertiary);
    --_label-quaternary: var(--glass-color-label-quaternary);
    --_red-text: var(--glass-color-red-text);
  }
  :host(:not([large-glass='same'])) .surface:state(glass-dimmed) .content {
    /* glass-allow-value: a step from 0% to 100% at half the fill: a mix of light and dark text would be grey on grey */
    --_covered: calc(clamp(0, (var(--glass-sheet-fill) - 0.5) * 1000, 1) * 100%);
    --glass-color-label: color-mix(in srgb, var(--_label) var(--_covered), var(--glass-material-clear-label));
    --glass-color-label-secondary: color-mix(in srgb, var(--_label-secondary) var(--_covered), var(--glass-material-clear-label-secondary));
    --glass-color-label-tertiary: color-mix(in srgb, var(--_label-tertiary) var(--_covered), var(--glass-material-clear-label-tertiary));
    --glass-color-label-quaternary: color-mix(in srgb, var(--_label-quaternary) var(--_covered), var(--glass-material-clear-label-quaternary));
    --glass-color-red-text: color-mix(in srgb, var(--_red-text) var(--_covered), var(--glass-material-clear-red-text));
    color: var(--glass-color-label);
  }

  .content {
    position: relative;
    box-sizing: border-box;
    block-size: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: var(--glass-radius-sheet);
    padding-block-start: 0;
    padding-block-end: calc(var(--glass-space-safe-area-bottom) + var(--glass-radius-sheet) * var(--glass-sheet-fill));
    padding-inline-start: calc(var(--glass-space-content) + var(--glass-space-safe-area-left));
    padding-inline-end: calc(var(--glass-space-content) + var(--glass-space-safe-area-right));
  }
  :host(:dir(rtl)) .content {
    padding-inline-start: calc(var(--glass-space-content) + var(--glass-space-safe-area-right));
    padding-inline-end: calc(var(--glass-space-content) + var(--glass-space-safe-area-left));
  }
  /* The content starts under the grabber slot (the capsule and the space above it). */
  :host(:state(has-grabber)) .content {
    padding-block-start: calc(var(--glass-space-sheet-grabber-top) + var(--glass-size-sheet-grabber-height));
  }

  .ruler {
    position: absolute;
    inline-size: 0;
    block-size: var(--glass-space-sheet-large-top);
    visibility: hidden;
    pointer-events: none;
  }

  /* The ruler of the size of a card (page sheet, form sheet): the subclass styles give it the block size that was asked for. */
  .card-size {
    position: absolute;
    inline-size: 0;
    visibility: hidden;
    pointer-events: none;
  }

  /*
   * A centred card (a regular width, see usesCard()): the dialog sits in the middle of the window, all four corners round, no gap
   * to the edges and no opaque fade (the large look is whole). The height still comes from the height channel, the pull from the offset.
   */
  :host(:state(centred)) dialog[part='dialog'] {
    /* glass-allow-value: 0px is the fallback of the keyboard inset hook before a sheet writes it (a hook, not a token) */
    inset: 0 0 var(--glass-env-keyboard-inset, 0px) 0;
    margin: auto;
    inline-size: calc(100% - 2 * var(--glass-space-sheet-large-top));
  }
  :host(:state(centred)) .surface {
    inset-block: 0;
  }
  :host(:state(centred)) .content,
  :host(:state(centred):dir(rtl)) .content {
    /* No grabber and no edge of the window to clear: the content inset on all four sides. */
    padding: var(--glass-space-content);
  }

  /* The grabber: a hit area as wide as the capsule plus a touch target, and as high as a touch target. */
  .grabber {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    box-sizing: border-box;
    margin-inline: auto;
    inline-size: calc(var(--glass-size-sheet-grabber-width) + 2 * var(--glass-size-hit-target));
    block-size: var(--glass-size-hit-target);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: default;
    touch-action: manipulation;
    -webkit-appearance: none;
    appearance: none;
    border-radius: var(--glass-radius-capsule);
  }
  span.grabber {
    pointer-events: none;
  }
  .capsule {
    position: absolute;
    inset-block-start: var(--glass-space-sheet-grabber-top);
    inset-inline: 0;
    margin-inline: auto;
    inline-size: var(--glass-size-sheet-grabber-width);
    block-size: var(--glass-size-sheet-grabber-height);
    border-radius: var(--glass-radius-sheet-grabber);
    background: var(--glass-color-sheet-grabber);
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /* Hidden grabber: the button stays in the tab order and shows while it has focus (keyboard users keep the alternative). */
  .grabber[data-visibility='hidden'] .capsule {
    opacity: 0;
  }
  .grabber[data-visibility='hidden']:focus-visible .capsule {
    opacity: 1;
  }
  :host(:state(grabber-pressed)) .capsule {
    background: var(--glass-color-sheet-grabber-pressed);
  }
  :host(:state(more-contrast)) .capsule {
    background: var(--glass-color-label-secondary);
  }

  /* Forced colours: system colours, a line around the sheet, a plain background. */
  @media (forced-colors: active) {
    dialog[part='dialog'] {
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      border: var(--glass-width-stroke) solid CanvasText;
    }
    .opaque,
    :host([large-glass='frosted']) .opaque,
    :host([large-glass='frosted']:state(more-contrast)) .opaque {
      background: Canvas;
      opacity: 1;
      backdrop-filter: none;
    }
    .capsule {
      background: CanvasText;
    }
  }
`;
