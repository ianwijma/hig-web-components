import { css } from 'lit';

/**
 * Styles of `glass-stepper`. Sizes come from the stepper tokens (S23-g): iOS is a 92x32 capsule with two 46x32 halves and a
 * 1x24 separator, macOS is a 20x24 control with radius 6, two 20x12 halves and a 14x1 separator. The halves are two
 * `glass-icon-button` elements: their fill, hover, press and disabled looks come from the button, their size and shape from here.
 * Positions are logical, so right-to-left needs no extra rule.
 */
export const stepperStyles = css`
  :host {
    /* The hit target as the stepper sees it. The buttons inside set the token again on their own host, so the halves read this copy. */
    --_hit-target: var(--glass-size-hit-target);
    --_hit-target-min: var(--glass-size-hit-target-min);
    display: inline-block;
    flex: none;
    vertical-align: middle;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }

  /* The capsule. iOS: the halves side by side; macOS: one above the other. */
  .base {
    position: relative;
    display: flex;
    flex-direction: row;
    box-sizing: border-box;
    inline-size: var(--glass-size-stepper-width);
    block-size: var(--glass-size-stepper-height);
    border-radius: var(--glass-size-stepper-radius);
    /* No overflow clip: it would cut the hit areas of the halves. */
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
  /* The inner button fills the half. Its corners are the capsule's on the outer side and square on the inner side: the capsule
     does not clip (that would cut the hit areas below), each half rounds its own outer corners. */
  .half::part(base) {
    inline-size: 100%;
    block-size: 100%;
    min-block-size: 0;
    border-radius: 0;
  }
  /* iOS, a row: the first half is the inline-start end, the second the inline-end end. */
  .half:first-of-type::part(base) {
    border-start-start-radius: var(--glass-size-stepper-radius);
    border-end-start-radius: var(--glass-size-stepper-radius);
  }
  .half:last-of-type::part(base) {
    border-start-end-radius: var(--glass-size-stepper-radius);
    border-end-end-radius: var(--glass-size-stepper-radius);
  }
  /* macOS, a column: the first half is the top, the second the bottom. */
  :host(:state(platform-macos)) .half:first-of-type::part(base) {
    border-radius: var(--glass-size-stepper-radius) var(--glass-size-stepper-radius) 0 0;
  }
  :host(:state(platform-macos)) .half:last-of-type::part(base) {
    border-radius: 0 0 var(--glass-size-stepper-radius) var(--glass-size-stepper-radius);
  }
  /* The hit area (S13-l: the hit target, 44 on touch and 28 with a mouse, centred on the half), as the buttons do it. It must not
     reach into the other half, so on the axis the halves share it is the half itself; on the other axis it grows evenly. iOS
     shares the inline axis (46 wide, so already over 44 on touch), macOS the block axis: the halves are 12 high, so each grows
     outward (the top half up, the bottom half down) to the minimum hit target (S23-i), and the shared edge stays the border. */
  .half::part(base)::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block: calc((min(100%, var(--_hit-target)) - var(--_hit-target)) / 2);
  }
  :host(:state(platform-macos)) .half::part(base)::before {
    inset-inline: calc((min(100%, var(--_hit-target)) - var(--_hit-target)) / 2);
  }
  :host(:state(platform-macos)) .half:first-of-type::part(base)::before {
    inset-block: min(0%, calc(100% - var(--_hit-target-min))) 0;
  }
  :host(:state(platform-macos)) .half:last-of-type::part(base)::before {
    inset-block: 0 min(0%, calc(100% - var(--_hit-target-min)));
  }
  /* The glyph size of the platform. */
  .half::part(icon) {
    --glass-icon-text-size: var(--glass-size-stepper-glyph);
    /* The glyph box can be taller than a macOS half (12) and would take presses from the half next to it. */
    pointer-events: none;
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
    /* The border sits outside the halves (content-box), so it neither clips the last half nor moves the separator off the join. */
    .base {
      box-sizing: content-box;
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
