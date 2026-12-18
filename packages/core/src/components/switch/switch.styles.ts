import { css } from 'lit';

/**
 * Styles of `glass-switch`. Sizes come from the switch tokens (iOS and macOS, small / medium / large, G24b-j).
 *
 * The thumb is placed by two numbers the motion controller animates on it: `--glass-switch-progress` (0 off, 1 on) and
 * `--glass-switch-grow` (0 at rest, 1 pressed). Both are read with a fallback, because the controller registers them on first use.
 * Positions are logical, so right-to-left needs no extra rule. The pressed thumb grows toward the inside of the track: its
 * start edge moves back by the growth times the progress, so the end of an "on" thumb stays at the track end.
 */
export const switchStyles = css`
  :host {
    --_track-width: var(--glass-size-switch-track-width);
    --_track-height: var(--glass-size-switch-track-height);
    --_knob-width: var(--glass-size-switch-knob-width);
    --_knob-height: var(--glass-size-switch-knob-height);
    --_grow-width: calc(var(--glass-size-switch-knob-pressed-width) - var(--_knob-width));
    --_grow-height: calc(var(--glass-size-switch-knob-pressed-height) - var(--_knob-height));
    --_pad: calc((var(--_track-height) - var(--_knob-height)) / 2);
    --_travel: calc(var(--_track-width) - 2 * var(--_pad) - var(--_knob-width));
    /* Increase Contrast borders and marks: four hairlines. */
    --_strong: calc(var(--glass-width-stroke) * 4);
    --_mark-size: calc(var(--_knob-height) * 0.5);
    display: inline-block;
    position: relative;
    box-sizing: border-box;
    flex: none;
    vertical-align: middle;
    inline-size: var(--_track-width);
    block-size: var(--_track-height);
    border-radius: var(--glass-radius-capsule);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  /* The motion channels are written on .base, so the track, the thumb and the marks all read them. They are read here, on
     the element that holds them: a custom property that uses var() is resolved where it is declared. */
  .base {
    --_progress: var(--glass-switch-progress, 0);
    --_grow: var(--glass-switch-grow, 0);
    position: absolute;
    inset: 0;
    display: block;
  }

  /* Track: label-tertiary off, accent on. The colour follows the thumb, so it moves with the spring and with a drag. */
  .track {
    position: absolute;
    inset: 0;
    border-radius: var(--glass-radius-capsule);
    background: color-mix(
      in srgb,
      var(--glass-color-accent) calc(clamp(0, var(--_progress), 1) * 100%),
      var(--glass-color-label-tertiary)
    );
  }
  /* macOS pressed: a dark overlay on the track (kit). */
  .track::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: color-mix(in srgb, black 8%, transparent);
    opacity: 0;
  }
  :host(:state(platform-macos):state(pressed)) .track::after {
    opacity: 1;
  }

  /* Thumb: rest size at the progress, growing toward the inside of the track while pressed or dragged. */
  .thumb {
    position: absolute;
    inset-block: 0;
    margin-block: auto;
    inset-inline-start: calc(
      var(--_pad) + var(--_progress) * var(--_travel) - var(--_grow) * var(--_grow-width) * var(--_progress)
    );
    inline-size: calc(var(--_knob-width) + var(--_grow) * var(--_grow-width));
    block-size: calc(var(--_knob-height) + var(--_grow) * var(--_grow-height));
    border-radius: var(--glass-radius-capsule);
    pointer-events: none;
  }
  /* Solid white at rest (G24b-l). It fades out as the thumb becomes glass. */
  .fill {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border-radius: inherit;
    background: white;
    box-shadow: 0 var(--glass-width-stroke) calc(var(--glass-width-stroke) * 6)
      color-mix(in srgb, black 25%, transparent);
    opacity: calc(1 - var(--_grow));
  }
  .lens {
    position: absolute;
    inset: 0;
    display: block;
    opacity: var(--_grow);
  }

  /* On/off marks: only under Increase Contrast (G24b-n). I shows while on, O while off. */
  .mark {
    display: none;
    position: absolute;
    inset-block: 0;
    margin-block: auto;
    box-sizing: border-box;
    block-size: var(--_mark-size);
    pointer-events: none;
  }
  :host(:state(more-contrast)) .mark {
    display: block;
  }
  .mark-on {
    inline-size: var(--_strong);
    inset-inline-start: calc(var(--_pad) + var(--_travel) / 2 - var(--_strong) / 2);
    border-radius: var(--glass-radius-capsule);
    background: white;
    opacity: clamp(0, var(--_progress), 1);
  }
  .mark-off {
    inline-size: var(--_mark-size);
    inset-inline-start: calc(var(--_pad) + var(--_knob-width) + var(--_travel) / 2 - var(--_mark-size) / 2);
    border: var(--_strong) solid var(--glass-color-label-secondary);
    border-radius: var(--glass-radius-capsule);
    opacity: calc(1 - clamp(0, var(--_progress), 1));
  }

  /* Increase Contrast: a border on the track and on the thumb. */
  :host(:state(more-contrast)) .track {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label);
  }
  :host(:state(more-contrast)) .fill {
    border: var(--_strong) solid var(--glass-color-label);
  }

  /* The input is transparent and covers the whole switch: it takes pointer, focus and label clicks. */
  .ruler {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: var(--_travel);
    block-size: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .control {
    appearance: none;
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: transparent;
    cursor: pointer;
  }
  :host(:state(disabled)) .control {
    cursor: default;
  }
  /* Touch: the input grows to the hit target around the track. The track keeps its size. */
  @media (pointer: coarse) {
    .control {
      /* Centred on the track in both axes: with inset 0 and auto margins a box wider than its container is not centred. */
      inset: auto;
      inset-inline-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      inset-block-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      margin: 0;
      inline-size: max(100%, var(--glass-size-hit-target));
      block-size: max(100%, var(--glass-size-hit-target));
    }
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .track,
    .fill,
    .mark {
      forced-color-adjust: none;
    }
    .track {
      background: ButtonFace;
      box-shadow: none;
      border: var(--_strong) solid CanvasText;
    }
    :host(:state(checked)) .track {
      background: Highlight;
    }
    .fill {
      background: Canvas;
      border: var(--_strong) solid CanvasText;
      box-shadow: none;
    }
    .mark-on {
      background: HighlightText;
    }
    .mark-off {
      border-color: CanvasText;
    }
    :host(:state(disabled)) .track,
    :host(:state(disabled)) .fill {
      border-color: GrayText;
    }
  }
`;
