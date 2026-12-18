import { css } from 'lit';

/**
 * Styles of `glass-progress-circle` (S41, C6-02). The box is the spinner box (`--glass-size-spinner`: iOS 14 / 20 / 35, macOS 16 / 24 / 32)
 * and the ring stroke is `--glass-size-progress-ring-stroke`.
 *
 * The ring is two SVG circles drawn with CSS geometry (`r`, `cx`, `cy`), so the stroke is a real length and not a share of a view box.
 * The arc is one path of length 100 (`pathLength`): its dash is the progress (`--glass-progress`, 0 to 1, from the progress base)
 * times 100. It starts at 12 o'clock and runs clockwise. SVG is not mirrored by `dir`, so right-to-left text does not change it (S41-j).
 */
export const progressCircleStyles = css`
  :host {
    --_size: var(--glass-size-spinner);
    --_stroke: var(--glass-size-progress-ring-stroke);
    display: inline-block;
    box-sizing: border-box;
    inline-size: var(--_size);
    block-size: var(--_size);
    flex: none;
    vertical-align: middle;
  }
  :host([hidden]) {
    display: none;
  }
  .base {
    --_progress: var(--glass-progress, 0);
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
  .ring {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
    fill: none;
  }
  .ring circle {
    cx: 50%;
    cy: 50%;
    r: calc((var(--_size) - var(--_stroke)) / 2);
    stroke-width: var(--_stroke);
  }
  .track {
    stroke: var(--glass-color-progress-track);
  }
  .arc {
    stroke: var(--glass-color-accent);
    stroke-linecap: round;
    /* 12 o'clock, clockwise: the circle starts at 3 o'clock, so it is turned a quarter back about the middle. */
    transform: rotate(-90deg);
    transform-origin: 50% 50%;
    /* The path is 100 long (pathLength), so the dash is the progress in percent. */
    /* glass-allow-value: lengths, not numbers: Firefox drops a calc() that resolves to a plain number here (1px is 1 user unit of the 100 long path) */
    stroke-dasharray: calc(clamp(0, var(--_progress), 1) * 100 * 1px) calc(100 * 1px);
    /* A round cap would draw a dot at 0. */
    opacity: clamp(0, var(--_progress) * 1000, 1);
  }
  /* Indeterminate: the spinner draws the spokes and the ring is not shown. */
  .spinner {
    position: absolute;
    inset: 0;
    display: none;
  }
  :host(:state(indeterminate)) .ring {
    display: none;
  }
  :host(:state(indeterminate)) .spinner {
    display: block;
  }

  /* The native progress carries the semantics and is not drawn. */
  progress {
    position: absolute;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    inline-size: 1px;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    block-size: 1px;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    margin: -1px;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip-path: inset(50%);
    appearance: none;
  }

  /* Increase Contrast: a track you can see on a light and a dark page. */
  :host(:state(more-contrast)) .track {
    stroke: var(--glass-color-label-secondary);
  }

  /* Forced colours: the track is GrayText, the arc Highlight. */
  @media (forced-colors: active) {
    .ring {
      forced-color-adjust: none;
    }
    .track {
      stroke: GrayText;
    }
    .arc {
      stroke: Highlight;
    }
  }
`;
