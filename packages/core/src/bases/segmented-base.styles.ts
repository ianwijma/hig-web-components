import { css } from 'lit';

/**
 * Styles of the segmented base (S24): the track, the segments, the thumb and the states. Logical properties only.
 *
 * The thumb is placed by two numbers the motion controller animates on `.base`: `--glass-segmented-position` (the index of the
 * segment it covers, 0 for the first) and `--glass-segmented-grow` (0 at rest, 1 pressed or dragged). Both are read with a
 * fallback, because the controller registers them on first use. `--_count` (the number of segments) is written on `.base` by
 * the base. Positions are logical, so right-to-left needs no extra rule.
 */
export const segmentedBaseStyles = css`
  :host {
    --_pad: var(--glass-space-segmented-pad);
    --_height: var(--glass-size-segmented-height);
    --_radius: var(--glass-radius-segmented-track);
    --_thumb-radius: var(--glass-radius-segmented-thumb);
    /* The thumb grows by this much on each side while it is pressed or dragged (PROVISIONAL, three times the padding). */
    --_grow-extra: calc(var(--_pad) * 3);
    /* Increase Contrast borders: four hairlines. */
    --_strong: calc(var(--glass-width-stroke) * 4);
    display: inline-flex;
    box-sizing: border-box;
    vertical-align: middle;
    max-inline-size: 100%;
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

  /* The track. The motion channels are written here, so the thumb reads them. */
  .base {
    --_position: var(--glass-segmented-position, 0);
    --_grow: var(--glass-segmented-grow, 0);
    /* One segment: the inside of the track divided by the count. A percentage of the track's width, where it is used. */
    --_cell: calc((100% - 2 * var(--_pad)) / var(--_count, 1));
    position: relative;
    flex: 1 1 auto;
    min-inline-size: 0;
    box-sizing: border-box;
    display: grid;
    grid-auto-flow: column;
    /* Equal widths (HIG): every column is as wide as the widest segment. */
    grid-auto-columns: minmax(0, 1fr);
    min-block-size: var(--_height);
    padding: var(--_pad);
    border-radius: var(--_radius);
    background: var(--glass-color-fill-tertiary);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-size-segmented-text);
    line-height: var(--glass-size-segmented-line-height);
    font-weight: var(--glass-font-segmented-weight);
    letter-spacing: var(--glass-font-segmented-tracking);
  }
  :host(:state(platform-macos)) .base {
    background: var(--glass-color-segmented-track-macos);
  }

  /* The thumb: sized and placed by the position, growing outwards while pressed or dragged. */
  .thumb {
    position: absolute;
    inset-block: calc(var(--_pad) - var(--_grow) * var(--_grow-extra));
    inset-inline-start: calc(var(--_pad) + var(--_position) * var(--_cell) - var(--_grow) * var(--_grow-extra));
    inline-size: calc(var(--_cell) + 2 * var(--_grow) * var(--_grow-extra));
    border-radius: var(--_thumb-radius);
    pointer-events: none;
  }
  /* Solid at rest. It fades out as the thumb becomes glass. */
  .fill {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border-radius: inherit;
    background: var(--glass-color-segmented-thumb);
    box-shadow: var(--glass-shadow-segmented-thumb);
    opacity: calc(1 - var(--_grow));
  }
  .lens {
    position: absolute;
    inset: 0;
    display: block;
    opacity: var(--_grow);
  }

  /* A segment: the label that wraps the radio, the slotted text or icon, and the room around it. */
  .segment {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    min-inline-size: 0;
    padding-inline: var(--glass-space-segmented-inline);
    border-radius: var(--_thumb-radius);
    cursor: pointer;
  }
  /* The segment and the sizer share one cell. */
  .segment ::slotted(*) {
    grid-area: 1 / 1;
  }
  /* A hidden copy of the text in the selected (bold) weight: every column is as wide as the widest bold label, so choosing another segment does not resize the control. Not drawn, not read. */
  .sizer {
    grid-area: 1 / 1;
    visibility: hidden;
    block-size: 0;
    overflow: hidden;
    white-space: nowrap;
    pointer-events: none;
    font-weight: var(--glass-font-segmented-weight-selected);
  }
  /* \`selected\` is set from the value, not from \`:checked\`: a selected segment that is disabled has no checked radio. */
  .segment.selected {
    font-weight: var(--glass-font-segmented-weight-selected);
  }
  :host(:not(:state(disabled))) .segment:has(.control:disabled) {
    opacity: var(--glass-opacity-disabled);
  }
  .segment:has(.control:disabled),
  :host(:state(disabled)) .segment {
    cursor: default;
  }
  /* Hover: a pointer that can hover, over an enabled segment that is not the thumb. */
  @media (hover: hover) {
    .segment:hover:not(.selected, :has(.control:disabled)) {
      background: color-mix(in srgb, var(--glass-color-label) 6%, transparent);
    }
  }

  /* The separator between two segments that are not next to the thumb: macOS only (kit). */
  .segment.separator::before {
    content: '';
    display: none;
    position: absolute;
    inset-inline-start: 0;
    inset-block: 0;
    margin-block: auto;
    inline-size: var(--glass-width-separator);
    block-size: var(--glass-size-segmented-separator-height);
    background: var(--glass-color-segmented-separator-macos);
  }
  :host(:state(platform-macos)) .segment.separator::before {
    display: block;
  }

  /* The native radio covers the whole segment. It is transparent and takes pointer, focus and keys. */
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
    border-radius: inherit;
    background: transparent;
    cursor: inherit;
  }
  /* Touch: the radio grows to the hit target around the segment, centred. The control keeps its size. */
  @media (pointer: coarse) {
    /* Only the block axis grows. A minimum width would overflow a narrow column; the radio is as wide as its segment, so the hit areas stay centred and never overlap. */
    .control {
      inset: auto;
      inset-inline-start: 0;
      inset-block-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      block-size: max(100%, var(--glass-size-hit-target));
    }
  }

  /* Focus: the Apple ring (setting) on the segment, else the browser ring on the radio. */
  :host(:state(focus-ring-apple)) .control:focus-visible {
    outline: none;
  }
  /* The same ring as \`focusRingStyles\` (accent at 50%, outside and inside), but on the segment: the radio is taller than it on touch. */
  :host(:state(focus-ring-apple)) .segment:has(.control:focus-visible) {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }

  /* Increase Contrast: a border on the track and on the thumb. */
  :host(:state(more-contrast)) .base {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label);
  }
  :host(:state(more-contrast)) .fill {
    border: var(--_strong) solid var(--glass-color-label);
  }
  /* Invalid after the user touched the control (like :user-invalid): a red ring. It comes after the contrast ring, so it wins. */
  :host(:state(invalid)) .base {
    box-shadow: 0 0 0 var(--glass-width-field-ring) var(--glass-color-red);
  }

  /* Forced colours: system colours only. Selected is Highlight, disabled is GrayText, focus is an outline. */
  @media (forced-colors: active) {
    .base,
    .fill,
    .segment {
      forced-color-adjust: none;
    }
    .base {
      background: ButtonFace;
      color: ButtonText;
      box-shadow: none;
      border: var(--glass-width-stroke) solid ButtonText;
    }
    .fill {
      background: Highlight;
      border: 0;
      box-shadow: none;
    }
    .segment.selected {
      color: HighlightText;
    }
    .segment:hover:not(.selected, :has(.control:disabled)) {
      background: transparent;
      text-decoration: underline;
    }
    .segment:has(.control:disabled) {
      color: GrayText;
      opacity: 1;
    }
    .segment.selected:has(.control:disabled) {
      color: Canvas;
    }
    :host(:state(disabled)) .fill,
    :host(:state(selected-disabled)) .fill {
      background: GrayText;
    }
    :host(:state(disabled)) {
      opacity: 1;
    }
    :host(:state(disabled)) .base,
    :host(:state(disabled)) .segment {
      color: GrayText;
    }
    :host(:state(disabled)) .segment.selected {
      color: Canvas;
    }
    .segment.separator::before {
      background: ButtonText;
    }
    /* The Apple ring is an accent shadow with no system colour: here the ring is the same outline in both focus ring settings. */
    .control:focus-visible,
    :host(:state(focus-ring-apple)) .control:focus-visible {
      outline: var(--glass-width-focus-ring) solid CanvasText;
      outline-offset: calc(var(--glass-width-focus-ring) * -1);
    }
    :host(:state(focus-ring-apple)) .segment:has(.control:focus-visible) {
      outline: none;
      box-shadow: none;
    }
    /* Invalid: the red ring has no system colour, so the track border turns dashed (colour alone must not carry it). */
    :host(:state(invalid)) .base {
      box-shadow: none;
      border-style: dashed;
      border-color: LinkText;
    }
  }
`;
