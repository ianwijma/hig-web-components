import { css, type CSSResult } from 'lit';

/**
 * A colour over a checkerboard, so a see-through colour can be told from a pale one. Reads `--_color`. Used by the preview of the
 * picker, its opacity slider and the colour well.
 */
export const checkerboard: CSSResult = css`conic-gradient(color-mix(in srgb, black 25%, white) 25%, white 0 50%, color-mix(in srgb, black 25%, white) 0 75%, white 0) 0 0 / var(--glass-size-color-picker-checker) var(--glass-size-color-picker-checker)`;

/**
 * Styles of `glass-color-picker`. The colours and the position of the spectrum thumb come from custom properties that the
 * component writes: `--_color`, `--_opaque`, `--_x` and `--_y` on the base, `--_from` and `--_to` on a slider row.
 */
export const colorPickerStyles = css`
  :host {
    --_strong: calc(var(--glass-width-stroke) * 4);
    --_hairline: 0 0 0 var(--glass-width-separator) var(--glass-color-separator);
    /* The start side of a slider. */
    --_toward: to right;
    display: block;
    box-sizing: border-box;
    inline-size: var(--glass-size-color-picker-width);
    max-inline-size: 100%;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    text-align: start;
    -webkit-tap-highlight-color: transparent;
  }
  :host(:dir(rtl)) {
    --_toward: to left;
  }
  :host([hidden]) {
    display: none;
  }
  .base {
    display: grid;
    gap: var(--glass-space-color-picker-gap);
  }
  .header,
  .footer {
    display: flex;
    align-items: center;
    gap: var(--glass-space-color-picker-gap);
  }
  .views,
  .hex {
    flex: 1 1 0;
    min-inline-size: 0;
  }
  /* The three views share one height, so a switch does not move what is below. */
  .panel {
    display: grid;
    aspect-ratio: 12 / 10;
    /* The colour well lowers it in a low window. The sliders keep the height they need: a minimum wins over a maximum. */
    min-block-size: min-content;
    max-block-size: var(--_glass-color-panel-max, none);
  }
  :host(:state(disabled)) :is(.grid, .spectrum, .preview, .caption) {
    opacity: var(--glass-opacity-disabled);
  }

  /* Grid */
  .grid {
    display: flex;
    flex-direction: column;
    position: relative;
    border-radius: var(--glass-radius-small);
    /* So the white cells have an edge on a white page. */
    box-shadow: var(--_hairline);
    touch-action: none;
    cursor: pointer;
  }
  .row {
    display: flex;
    flex: 1 1 0;
  }
  .cell {
    flex: 1 1 0;
    forced-color-adjust: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .row:first-child .cell:first-child {
    border-start-start-radius: var(--glass-radius-small);
  }
  .row:first-child .cell:last-child {
    border-start-end-radius: var(--glass-radius-small);
  }
  .row:last-child .cell:first-child {
    border-end-start-radius: var(--glass-radius-small);
  }
  .row:last-child .cell:last-child {
    border-end-end-radius: var(--glass-radius-small);
  }
  /* A white frame with a dark line on both sides, so it shows on every colour. */
  .cell[aria-selected='true'] {
    z-index: 1;
    border-radius: calc(var(--glass-radius-small) / 3);
    box-shadow:
      0 0 0 var(--glass-width-separator) color-mix(in srgb, black 45%, transparent),
      inset 0 0 0 calc(var(--glass-width-separator) * 2) white,
      inset 0 0 0 calc(var(--glass-width-separator) * 3) color-mix(in srgb, black 45%, transparent);
  }
  .cell[aria-selected='true'],
  .cell:focus-visible {
    /* Above its neighbours. The measuring of the rows uses the layout position, which this does not change. */
    position: relative;
  }
  .cell:focus-visible {
    z-index: 2;
  }

  /* Spectrum: the hue from side to side, white at the top, black at the bottom. Not mirrored: it is a picture, not a line of text. */
  .spectrum {
    position: relative;
    direction: ltr;
    border-radius: var(--glass-radius-small);
    background:
      linear-gradient(white, transparent 50%, black),
      linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red);
    box-shadow: var(--_hairline);
    forced-color-adjust: none;
    touch-action: none;
    cursor: crosshair;
  }
  .thumb {
    position: absolute;
    inset-inline-start: calc(var(--_x, 0) * 100%);
    inset-block-start: calc(var(--_y, 1) * 100%);
    box-sizing: border-box;
    inline-size: var(--glass-size-color-picker-thumb);
    block-size: var(--glass-size-color-picker-thumb);
    margin: calc(var(--glass-size-color-picker-thumb) / -2);
    border: calc(var(--glass-width-separator) * 3) solid white;
    border-radius: var(--glass-radius-capsule);
    background: var(--_opaque);
    box-shadow:
      0 0 0 var(--glass-width-separator) color-mix(in srgb, black 30%, transparent),
      0 var(--glass-width-separator) calc(var(--glass-width-separator) * 4) color-mix(in srgb, black 30%, transparent);
    pointer-events: none;
  }
  .axis {
    appearance: none;
    -webkit-appearance: none;
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    background: transparent;
    border-radius: inherit;
    pointer-events: none;
  }
  .axis::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    opacity: 0;
  }
  .axis::-moz-range-thumb {
    opacity: 0;
  }
  .axis::-moz-range-track {
    background: transparent;
  }

  /* Sliders */
  .sliders {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .slider {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--glass-space-color-picker-gap);
  }
  .caption {
    grid-column: 1 / -1;
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    color: var(--glass-color-label);
  }
  :host(:state(more-contrast)) .caption {
    font-weight: var(--glass-font-footnote-weight-emphasized);
  }
  /* A tall track in the colours that the slider reaches, with a round thumb inside it. The slider reads its size tokens. */
  .channel {
    --glass-size-slider-min-width: 0;
    --glass-size-slider-track-height: var(--glass-size-color-picker-track);
    --glass-size-slider-track-radius: var(--glass-radius-capsule);
    --glass-size-slider-thumb-width: var(--glass-size-color-picker-knob);
    --glass-size-slider-thumb-height: var(--glass-size-color-picker-knob);
    --glass-size-slider-lens-width: calc(var(--glass-size-color-picker-knob) * 1.5);
    --glass-size-slider-lens-height: calc(var(--glass-size-color-picker-knob) * 1.5);
    /* The track reaches past the travel of the thumb, so the space around the thumb is the same at the ends as above it. */
    --_over: calc((var(--glass-size-color-picker-track) - var(--glass-size-color-picker-knob)) / 2);
    --_end: calc(var(--glass-size-color-picker-track) / 2);
    box-sizing: border-box;
    padding-inline: var(--_over);
  }
  .channel::part(track) {
    inset-inline: calc(-1 * var(--_over));
    background: linear-gradient(var(--_toward), var(--_from) var(--_end), var(--_to) calc(100% - var(--_end)));
    box-shadow: inset var(--_hairline);
    forced-color-adjust: none;
  }
  .slider[data-channel='a'] .channel::part(track) {
    background:
      linear-gradient(var(--_toward), var(--_from) var(--_end), var(--_to) calc(100% - var(--_end))),
      ${checkerboard};
  }
  .channel::part(fill) {
    background: transparent;
  }
  .number,
  .hex {
    --glass-size-text-field-min-width: 0;
    --glass-size-text-field-height: var(--glass-size-field-height);
  }
  .number {
    inline-size: var(--glass-size-color-picker-field);
  }

  /* Footer */
  .preview {
    flex: none;
    inline-size: var(--glass-size-field-height);
    block-size: var(--glass-size-field-height);
    border-radius: var(--glass-radius-small);
    background:
      linear-gradient(var(--_color), var(--_color)),
      ${checkerboard};
    box-shadow: inset var(--_hairline);
    forced-color-adjust: none;
  }

  :host(:state(more-contrast)) :is(.grid, .spectrum, .preview) {
    outline: var(--_strong) solid var(--glass-color-label);
  }
  @media (forced-colors: active) {
    .grid,
    .spectrum,
    .preview {
      outline: var(--glass-width-separator) solid CanvasText;
    }
    .cell[aria-selected='true'] {
      outline: calc(var(--glass-width-separator) * 2) solid Highlight;
    }
  }
`;
