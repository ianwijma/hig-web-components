import { css } from 'lit';

/**
 * Styles of `glass-progress-bar` (S41, C6-01). A capsule track with an accent fill that starts at the inline start, so right-to-left
 * text fills from the right. The thickness is `--glass-size-progress-bar-thickness` (iOS 4, macOS small 6 / medium 10).
 *
 * Two numbers drive the drawing, both animated by the motion controller on `.base`: `--glass-progress` (0 to 1, the fill, from the
 * progress base) and `--glass-progress-sweep` (0 to 1, the indeterminate segment on its way across the track). They are read with a
 * fallback because the controller registers them on first use. The segment is drawn in its own box with logical offsets, so the
 * sweep is mirrored in right-to-left text without a rule.
 */
export const progressBarStyles = css`
  :host {
    --_thickness: var(--glass-size-progress-bar-thickness);
    /* Increase Contrast edge: four hairlines. */
    --_strong: calc(var(--glass-width-stroke) * 4);
    display: block;
    box-sizing: border-box;
    /* A bar never gets shorter than ten times its thickness (the size token has no width of its own). */
    min-inline-size: calc(var(--_thickness) * 10);
    block-size: var(--_thickness);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  .base {
    --_progress: var(--glass-progress, 0);
    --_sweep: var(--glass-progress-sweep, 0);
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
  .track {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-progress-track);
  }
  /* Determinate: from the inline start, as wide as the progress. */
  .fill {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    inline-size: calc(clamp(0, var(--_progress), 1) * 100%);
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-accent);
  }
  /* Indeterminate: a segment 40% of the track wide. The sweep takes it from fully before the track (0) to fully behind it (1). */
  .segment {
    position: absolute;
    inset-block: 0;
    inset-inline-start: calc(-40% + var(--_sweep) * 140%);
    inline-size: 40%;
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-accent);
    display: none;
  }
  :host(:state(indeterminate)) .fill {
    display: none;
  }
  :host(:state(indeterminate)) .segment {
    display: block;
  }
  /* Reduce Motion, motion="none" or motion-loop="none": the segment stands still and spans the whole track. Under Reduce Motion
     it pulses its opacity (the loop). */
  :host(:state(indeterminate-still)) .segment {
    inset-inline-start: 0;
    inline-size: 100%;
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

  /* Increase Contrast: a stronger edge on the track. */
  :host(:state(more-contrast)) .track {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label-secondary);
  }

  /* Forced colours: the track has a CanvasText border, the fill is Highlight. A still indeterminate segment is a centred part of the
     track, so it does not look like a full bar. */
  @media (forced-colors: active) {
    .track,
    .fill,
    .segment {
      forced-color-adjust: none;
    }
    .track {
      background: Canvas;
      box-shadow: none;
      border: var(--glass-width-stroke) solid CanvasText;
    }
    .fill,
    .segment {
      background: Highlight;
    }
    :host(:state(indeterminate-still)) .segment {
      inset-inline-start: 30%;
      inline-size: 40%;
    }
  }
`;
