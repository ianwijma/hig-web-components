import { css } from 'lit';

/**
 * Styles of `glass-digit-entry`: a row of filled cells with one transparent native input over all of them. The fill is the
 * secondary system fill, not the one of the text field: empty cells tell how many digits are left, and on a white page the
 * macOS field is white with a faint ring. The row runs from left to right in every text direction, as numbers do, and sits at
 * the inline start of the host. The cells shrink together when the row does not fit.
 */
export const digitEntryStyles = css`
  :host {
    display: block;
    box-sizing: border-box;
    inline-size: fit-content;
    max-inline-size: 100%;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }

  .base {
    position: relative;
    direction: ltr;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, var(--glass-size-digit-entry-width));
    gap: var(--glass-space-digit-entry-gap);
  }

  .cell {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    block-size: var(--glass-size-digit-entry-height);
    border-radius: var(--glass-radius-small);
    background: var(--glass-color-fill-secondary);
    font-size: var(--glass-size-digit-entry-text);
    line-height: 1;
    font-weight: var(--glass-font-field-weight);
    font-variant-numeric: tabular-nums;
  }

  /* A secure digit is drawn, not a character: a dot of every font sits at another height. */
  .dot,
  .asterisk {
    display: block;
    inline-size: var(--glass-size-digit-entry-dot);
    block-size: var(--glass-size-digit-entry-dot);
  }
  .dot {
    border-radius: var(--glass-radius-capsule);
    background: currentColor;
  }

  /* The caret of the active empty cell. It stands still: the ring says where the focus is. */
  .cell[data-active]:not([data-filled])::after {
    content: '';
    position: absolute;
    inline-size: calc(2 * var(--glass-width-separator));
    block-size: var(--glass-size-digit-entry-text);
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-accent);
  }

  /* The native input lies over the cells and takes every press. Its own text, caret and selection are not drawn. */
  .control {
    appearance: none;
    position: absolute;
    inset-inline: 0;
    /* At least as high as a hit target, centred on the cells (S13-l). A cell is as wide as it is drawn, plus half the gap on each side. */
    inset-block-start: 50%;
    translate: 0 -50%;
    inline-size: 100%;
    block-size: 100%;
    min-block-size: var(--glass-size-hit-target);
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--glass-radius-small);
    outline: none;
    background: transparent;
    color: transparent;
    -webkit-text-fill-color: transparent;
    caret-color: transparent;
    font: inherit;
    font-size: var(--glass-size-digit-entry-text);
    cursor: text;
  }
  .control::selection {
    background: transparent;
    color: transparent;
  }
  /* Autofill keeps the look: the delay keeps the browser's tint out (Chromium paints it with an important rule). */
  .control:-webkit-autofill,
  .control:autofill {
    -webkit-text-fill-color: transparent;
    transition: background-color calc(var(--glass-motion-fade-duration) * 1000000) ease-in-out 0s;
  }
  :host(:state(disabled)) .control,
  :host(:state(readonly)) .control {
    cursor: default;
  }

  /* Focus: the ring sits on the active cell, the browser's by default, the Apple ring when the setting is on. */
  .cell[data-active] {
    outline: auto;
  }
  :host(:state(focus-ring-apple)) .cell[data-active] {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }

  /* Increase Contrast: a strong ring in the label colour, and the emphasized weight of the body style (S03-k). */
  :host(:state(more-contrast)) .cell {
    box-shadow: 0 0 0 var(--glass-width-field-ring) var(--glass-color-label);
    font-weight: var(--glass-font-body-weight-emphasized);
  }
  /* Invalid after the user touched the field: a red ring on every cell. It comes after the contrast ring, so it wins. */
  :host(:state(invalid)) .cell {
    box-shadow: 0 0 0 var(--glass-width-field-ring) var(--glass-color-red);
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .cell {
      forced-color-adjust: none;
      background: Field;
      color: FieldText;
      box-shadow: none;
      border: var(--glass-width-field-ring) solid ButtonBorder;
    }
    .cell[data-active],
    :host(:state(focus-ring-apple)) .cell[data-active] {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
    .cell[data-active]:not([data-filled])::after {
      background: FieldText;
    }
    :host(:state(disabled)) .cell {
      border-color: GrayText;
      color: GrayText;
    }
    /* Invalid: the red ring has no system colour, so the border turns dashed (colour alone must not carry it). */
    :host(:state(invalid)) .cell {
      box-shadow: none;
      border-style: dashed;
      border-color: LinkText;
    }
  }
`;
