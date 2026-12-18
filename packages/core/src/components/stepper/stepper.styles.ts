import { css } from 'lit';

/**
 * Styles of `glass-stepper`. Sizes come from the stepper tokens (S23-g): iOS is a 92x32 capsule with two 46x32 halves and a
 * 1x24 separator, macOS is a 20x24 control with radius 6, two 20x12 halves and a 14x1 separator. The halves are two
 * `glass-icon-button` elements: their fill, hover, press and disabled looks come from the button, their size and shape from here.
 * Positions are logical, so right-to-left needs no extra rule.
 */
export const stepperStyles = css`
  :host {
    display: inline-block;
    flex: none;
    vertical-align: middle;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }

  /* The capsule clips the halves to its shape. iOS: the halves side by side; macOS: one above the other. */
  .base {
    position: relative;
    display: flex;
    flex-direction: row;
    box-sizing: border-box;
    inline-size: var(--glass-size-stepper-width);
    block-size: var(--glass-size-stepper-height);
    border-radius: var(--glass-size-stepper-radius);
    overflow: hidden;
    isolation: isolate;
  }
  :host(:state(platform-macos)) .base {
    flex-direction: column;
  }

  /* The browser's focus ring, on the capsule: the input that has the focus is hidden. The Apple ring below is more specific and
     takes the outline away. */
  .base:has(.control:focus-visible) {
    outline: auto;
    outline-offset: calc(var(--glass-width-stroke) * 2);
  }
  /* The Apple ring (G12a-b) on the capsule: the same declarations as focusRingStyles, whose selector would hit the hidden input. */
  :host(:state(focus-ring-apple)) .base:has(.control:focus-visible) {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple)) .base:has(.control:focus-visible) {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
  }

  .surface {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .half {
    position: relative;
    flex: none;
    inline-size: var(--glass-size-stepper-half-width);
    block-size: var(--glass-size-stepper-half-height);
  }
  /* The inner button fills the half and has no corners of its own: the capsule clips it. */
  .half::part(base) {
    inline-size: 100%;
    block-size: 100%;
    min-block-size: 0;
    border-radius: 0;
  }
  /* The glyph size of the platform. */
  .half::part(icon) {
    --glass-icon-text-size: var(--glass-size-stepper-glyph);
  }
  /* macOS: the chevrons are the label colour, not the accent. A disabled half keeps the tertiary label of the button. */
  :host(:state(platform-macos)) .half:not(:state(disabled))::part(base) {
    color: var(--glass-color-label);
  }

  /* The line between the halves, centred on the capsule. */
  .separator {
    position: absolute;
    inset-inline-start: calc(50% - var(--glass-size-stepper-separator-width) / 2);
    inset-block-start: calc(50% - var(--glass-size-stepper-separator-height) / 2);
    inline-size: var(--glass-size-stepper-separator-width);
    block-size: var(--glass-size-stepper-separator-height);
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-label-tertiary);
    pointer-events: none;
  }
  :host(:state(platform-macos)) .separator {
    background: color-mix(in srgb, var(--glass-color-label) 6%, transparent);
  }

  /* The spin button: visually hidden, still focusable and in the accessibility tree. */
  .control {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    /* glass-allow-value: a visually hidden control is one pixel; there is no token for it */
    inline-size: 1px;
    /* glass-allow-value: a visually hidden control is one pixel; there is no token for it */
    block-size: 1px;
    margin: 0;
    padding: 0;
    border: 0;
    opacity: 0;
    overflow: hidden;
    clip-path: inset(50%);
    pointer-events: none;
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .base {
      border: var(--glass-width-stroke) solid ButtonText;
    }
    .separator {
      forced-color-adjust: none;
      background: ButtonText;
    }
    .surface {
      display: none;
    }
  }
`;
