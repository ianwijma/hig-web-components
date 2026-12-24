import { css } from 'lit';
import { materialTokenStyles } from '../tokens/material.generated';

/**
 * Styles of the wheel base (S27). Logical properties only.
 *
 * A wheel is a cylinder seen from the side: a row sits `--_d` rows from the middle and is turned by 17 degrees per row. The radius is the one
 * where the arc of 17 degrees is exactly one row high (1 / 17 degrees in radians = 3.3703), so the middle of the wheel follows the
 * finger 1:1. There is no perspective, like UIPickerView, so each row is a plain transform.
 *
 * `--glass-wheel-position` is the motion channel on `.wheel` and `--_i` the place of a row; both count from an origin near the
 * visible rows, so they stay small numbers (Firefox keeps CSS numbers as 32 bit floats).
 */
export const wheelBaseStyles = [
  materialTokenStyles,
  css`
    :host {
      --_row: var(--glass-size-wheel-row-height);
      --_radius: calc(var(--_row) * 3.3703);
      /* How strong the rows outside the band are, next to it and at the edge of the wheel. */
      --_near: 62%;
      --_far: 8%;
      display: block;
      box-sizing: border-box;
      inline-size: 100%;
      min-inline-size: min-content;
      max-inline-size: var(--glass-wheel-picker-width, var(--glass-size-wheel-picker-width));
      color: var(--glass-color-label);
      font-family: var(--glass-font-sans);
      font-size: var(--glass-font-title-3-size);
      line-height: var(--glass-font-title-3-line-height);
      font-weight: var(--glass-font-title-3-weight);
      letter-spacing: var(--glass-font-title-3-tracking);
      font-variant-numeric: tabular-nums;
      -webkit-tap-highlight-color: transparent;
      -webkit-user-select: none;
      user-select: none;
    }
    :host([hidden]) {
      display: none;
    }
    :host(:state(disabled)) {
      opacity: var(--glass-opacity-disabled);
    }

    .base {
      position: relative;
      display: flex;
      justify-content: center;
      gap: var(--glass-space-wheel-gap);
      block-size: calc(var(--_radius) * 2);
      padding-inline: var(--glass-space-wheel-inline);
      cursor: grab;
    }
    :host(:state(dragging)) .base {
      cursor: grabbing;
    }
    :host(:state(disabled)) .base {
      cursor: default;
    }

    /* The band over the selected row. It lies under the wheels. */
    .band {
      position: absolute;
      inset-inline: 0;
      inset-block-start: calc(50% - var(--_row) / 2);
      display: block;
      block-size: var(--_row);
      box-sizing: border-box;
      border-radius: var(--glass-radius-small);
      pointer-events: none;
    }
    .fill {
      background: var(--glass-color-fill-tertiary);
    }

    /* Hour and minute keep their order in right-to-left text, like the digits of a written time. */
    .run {
      display: flex;
      gap: inherit;
    }

    .column {
      position: relative;
      display: flex;
      align-items: center;
      min-inline-size: 0;
    }
    .wheel {
      position: relative;
      align-self: stretch;
      min-inline-size: var(--_row);
      padding-inline: var(--glass-space-wheel-inline);
      border-radius: var(--glass-radius-small);
      outline-offset: calc(var(--glass-width-focus-ring) * -1);
    }
    /* The rows fade towards the edges; the band stays at full strength, with a hard edge. A mask, so the focus ring is not faded. */
    .rows {
      --_edge: calc(50% - var(--_row) / 2);
      position: absolute;
      inset-block: 0;
      inset-inline: var(--glass-space-wheel-inline);
      mask-image: linear-gradient(
        to bottom,
        color-mix(in srgb, black var(--_far), transparent),
        color-mix(in srgb, black var(--_near), transparent) var(--_edge),
        black var(--_edge),
        black calc(100% - var(--_edge)),
        color-mix(in srgb, black var(--_near), transparent) calc(100% - var(--_edge)),
        color-mix(in srgb, black var(--_far), transparent)
      );
    }
    .row {
      --_d: calc(var(--_i, 0) - var(--glass-wheel-position, 0));
      position: absolute;
      inset-inline: 0;
      inset-block-start: calc(50% - var(--_row) / 2);
      block-size: var(--_row);
      line-height: var(--_row);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      /* A row on the back of the cylinder (past 90 degrees, 5.29 rows) is not drawn. Not with \`backface-visibility\`: WebKit ignores it inside a mask. */
      opacity: calc((5.29 - max(var(--_d), -1 * var(--_d))) * 1000);
      transform: rotateX(calc(var(--_d) * -17deg)) translateZ(var(--_radius));
    }
    .start .row {
      text-align: start;
    }
    .center .row {
      text-align: center;
    }
    .end .row {
      text-align: end;
    }
    .row.off {
      color: var(--glass-color-label-tertiary);
    }

    /* Hidden copies of the longest texts: they give the wheel its width, so it does not change while it turns. */
    .sizer {
      display: grid;
      block-size: 0;
      overflow: hidden;
      visibility: hidden;
      white-space: nowrap;
    }
    .sizer > span {
      grid-area: 1 / 1;
      /* The letter spacing is negative and also counts after the last letter, so the text is a little wider than its box. */
      padding-inline-end: 0.1em;
    }
    /* The unit beside a wheel (hours, min). It stays put while the wheel turns. Its line is as high as a row, in the text size of a row, so
       the smaller unit stands on the baseline of the number. */
    .unit {
      line-height: var(--_row);
      padding-inline-end: var(--glass-space-wheel-inline);
      white-space: nowrap;
    }
    .unit > span {
      font-size: var(--glass-font-headline-size);
      font-weight: var(--glass-font-headline-weight);
    }

    /* Glass at the clear level draws a dark dim, so the row on the band takes the light label in both schemes (G24b-t). */
    :host(:state(glass-dimmed)) :is(.row.centre, .unit) {
      color: var(--glass-material-clear-label);
    }

    /* The Apple focus ring, inside the wheel, so it does not cover the wheel beside it. */
    :host(:state(focus-ring-apple)) .wheel:focus-visible {
      outline: var(--glass-width-focus-ring) solid color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
    }

    /* Increase Contrast: a border around the band, bolder text on it, and rows that fade less. */
    :host(:state(more-contrast)) {
      --_near: 95%;
      --_far: 60%;
    }
    :host(:state(more-contrast)) .band {
      border: calc(var(--glass-width-stroke) * 4) solid var(--glass-color-label);
    }
    :host(:state(more-contrast)) :is(.row.centre, .wheel > .sizer) {
      font-weight: var(--glass-font-headline-weight);
    }

    /* Forced colours: system colours only, no fade, and the flat band instead of the glass one. */
    @media (forced-colors: active) {
      :host {
        --_near: 100%;
        --_far: 100%;
      }
      :host(:state(disabled)) {
        opacity: 1;
      }
      .band {
        forced-color-adjust: none;
        background: Highlight;
        border: 0;
      }
      .row,
      .unit {
        forced-color-adjust: none;
        color: CanvasText;
      }
      :host(:is(:state(glass-dimmed), :not(:state(glass-dimmed)))) :is(.row.centre, .unit) {
        color: HighlightText;
      }
      .row.off,
      :host(:state(disabled)) .row {
        color: GrayText;
      }
      :host(:state(disabled)) .band {
        background: GrayText;
      }
      :host(:state(disabled)) :is(.row.centre, .unit) {
        color: Canvas;
      }
      .wheel:focus-visible,
      :host(:state(focus-ring-apple)) .wheel:focus-visible {
        outline: var(--glass-width-focus-ring) solid CanvasText;
      }
    }
  `,
];
