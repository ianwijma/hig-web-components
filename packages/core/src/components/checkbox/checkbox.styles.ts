import { css } from 'lit';

/**
 * Styles of `glass-checkbox`. The macOS look on both platforms (S07-a), at the platform size from `--glass-size-checkbox-box`.
 *
 * The fill, the mark and the pressed shade are three numbers the motion controller animates on `.base`
 * (`--glass-checkbox-fill`, `--glass-checkbox-mark`, `--glass-checkbox-press`, 0 to 1). They are read with a fallback because the
 * controller registers them on first use. The shared layout, the input and the label are in `toggleLayoutStyles`.
 */
export const checkboxStyles = css`
  :host {
    --_size: var(--glass-size-checkbox-box);
    /* About a quarter of the box (UNVERIFIED: no Apple number). */
    --_radius: calc(var(--_size) * 0.25);
    /* Increase Contrast borders: four hairlines. */
    --_strong: calc(var(--glass-width-stroke) * 4);
  }
  .base {
    --_fill: var(--glass-checkbox-fill, 0);
    --_mark: var(--glass-checkbox-mark, 0);
    --_press: var(--glass-checkbox-press, 0);
  }

  /* Off: a white box in light, a faint white box in dark, with a hairline edge. */
  .box {
    background: light-dark(white, color-mix(in srgb, white 12%, transparent));
    box-shadow:
      inset 0 0 0 var(--glass-width-stroke) color-mix(in srgb, var(--glass-color-label) 28%, transparent),
      0 var(--glass-width-stroke) calc(var(--glass-width-stroke) * 2) color-mix(in srgb, black 10%, transparent);
  }
  /* On or mixed: the accent colour fades in over the box. */
  .box::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--glass-color-accent);
    opacity: clamp(0, var(--_fill), 1);
  }
  /* Pressed: a dark shade over the box. */
  .box::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: color-mix(in srgb, black 14%, transparent);
    opacity: clamp(0, var(--_press), 1);
  }

  /* The check or the dash: white on the accent fill. Only one of them shows. */
  .mark {
    position: absolute;
    inset: 0;
    z-index: 1;
    inline-size: 100%;
    block-size: 100%;
    fill: none;
    stroke: white;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: clamp(0, var(--_mark), 1);
  }
  .mark-dash,
  :host(:state(indeterminate)) .mark-check {
    display: none;
  }
  :host(:state(indeterminate)) .mark-dash {
    display: block;
  }

  /* Disabled and on or mixed: the whole control still dims (like the switch), but less than an off one. At the full dim the
     white mark and the half-faded fill blend into a dark page and the mark is almost gone. */
  :host(:state(disabled):state(checked)),
  :host(:state(disabled):state(indeterminate)) {
    opacity: calc(var(--glass-opacity-disabled) + 0.25);
  }

  /* Increase Contrast: a strong edge, a bolder mark. */
  :host(:state(more-contrast)) .box {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label);
  }
  :host(:state(more-contrast)) .mark {
    stroke-width: 2.4;
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .box,
    .box::before,
    .mark {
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
    .mark {
      stroke: HighlightText;
    }
    :host(:state(disabled)) .box {
      border-color: GrayText;
    }
    :host(:state(disabled)) .box::before {
      background: GrayText;
    }
  }
`;
