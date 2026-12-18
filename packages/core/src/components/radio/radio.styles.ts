import { css } from 'lit';

/**
 * Styles of `glass-radio`. The macOS look on both platforms (S07-a): a circle at `--glass-size-radio-circle`, the accent colour
 * and a white dot of `--glass-size-radio-dot` when checked.
 *
 * The fill (and the dot with it) and the pressed shade are two numbers the motion controller animates on `.base`
 * (`--glass-radio-fill`, `--glass-radio-press`, 0 to 1), read with a fallback because the controller registers them on first use.
 * The shared layout, the input and the label are in `toggleLayoutStyles`.
 */
export const radioStyles = css`
  :host {
    --_size: var(--glass-size-radio-circle);
    --_radius: 50%;
    /* Increase Contrast borders: four hairlines. */
    --_strong: calc(var(--glass-width-stroke) * 4);
  }
  .base {
    --_fill: var(--glass-radio-fill, 0);
    --_press: var(--glass-radio-press, 0);
  }

  /* Off: a white circle in light, a faint white circle in dark, with a hairline edge. */
  .box {
    background: light-dark(white, color-mix(in srgb, white 12%, transparent));
    box-shadow:
      inset 0 0 0 var(--glass-width-stroke) color-mix(in srgb, var(--glass-color-label) 28%, transparent),
      0 var(--glass-width-stroke) calc(var(--glass-width-stroke) * 2) color-mix(in srgb, black 10%, transparent);
  }
  /* On: the accent colour fades in over the circle. */
  .box::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--glass-color-accent);
    opacity: clamp(0, var(--_fill), 1);
  }
  /* Pressed: a dark shade over the circle. */
  .box::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: color-mix(in srgb, black 14%, transparent);
    opacity: clamp(0, var(--_press), 1);
  }
  .dot {
    position: absolute;
    inset: 0;
    z-index: 1;
    margin: auto;
    inline-size: var(--glass-size-radio-dot);
    block-size: var(--glass-size-radio-dot);
    border-radius: 50%;
    background: white;
    opacity: clamp(0, var(--_fill), 1);
  }

  /* Disabled and on: the whole control still dims (like the switch), but less than an off one. At the full dim the white dot
     and the half-faded fill blend into a dark page and the dot is almost gone. */
  :host(:state(disabled):state(checked)) {
    opacity: calc(var(--glass-opacity-disabled) + 0.25);
  }

  /* Increase Contrast: a strong edge. */
  :host(:state(more-contrast)) .box {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label);
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .box,
    .box::before,
    .dot {
      forced-color-adjust: none;
    }
    .box {
      background: Field;
      box-shadow: none;
      border: var(--_strong) solid CanvasText;
    }
    .box::before {
      background: Highlight;
    }
    .box::after {
      display: none;
    }
    .dot {
      background: HighlightText;
    }
    :host(:state(disabled)) .box {
      border-color: GrayText;
    }
    :host(:state(disabled)) .box::before {
      background: GrayText;
    }
  }
`;
