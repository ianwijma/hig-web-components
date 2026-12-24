import { css } from 'lit';
import { checkerboard } from '../color-picker/color-picker.styles';

/** Styles of `glass-color-well`. The component writes the colour to `--_color` on the base. */
export const colorWellStyles = css`
  :host {
    --_strong: calc(var(--glass-width-stroke) * 4);
    --_width: var(--glass-size-color-well-width);
    --_height: var(--glass-size-color-well-height);
    display: inline-block;
    vertical-align: middle;
    inline-size: var(--_width);
    block-size: var(--_height);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  .base {
    position: relative;
    display: block;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    padding: var(--glass-size-color-well-pad);
    border-radius: var(--glass-radius-capsule);
  }
  :host(:state(disabled)) .base {
    opacity: var(--glass-opacity-disabled);
  }
  .swatch {
    display: block;
    block-size: 100%;
    border-radius: inherit;
    background:
      linear-gradient(var(--_color, black), var(--_color, black)),
      ${checkerboard};
    box-shadow: inset 0 0 0 var(--glass-width-separator) var(--glass-color-separator);
    forced-color-adjust: none;
  }

  /* iOS: a rainbow ring around the colour. The mask cuts the middle out, so the page shows in the gap. */
  :host(:state(platform-ios)) .base::before {
    content: '';
    position: absolute;
    inset: 0;
    padding: var(--glass-size-color-well-ring);
    border-radius: inherit;
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
    mask:
      linear-gradient(black, black) content-box exclude,
      linear-gradient(black, black);
    pointer-events: none;
    forced-color-adjust: none;
  }

  /* macOS: a bordered rectangle, highlighted while its picker is open. */
  :host(:state(platform-macos)) .base {
    border-radius: var(--glass-radius-small);
    background: var(--glass-color-fill-secondary);
    box-shadow: 0 0 0 var(--glass-width-separator) var(--glass-color-separator);
  }
  :host(:state(platform-macos)) .swatch {
    border-radius: calc(var(--glass-radius-small) - var(--glass-size-color-well-pad));
  }
  :host(:state(platform-macos):state(open)) .base {
    background: var(--glass-color-accent);
  }

  /* The native button: not drawn, over the well, and at least the hit target large (44 on touch). Its text is the colour, for the name. */
  .control {
    appearance: none;
    -webkit-appearance: none;
    position: absolute;
    inset-inline-start: calc((100% - max(100%, var(--glass-size-hit-target))) / 2);
    inset-block-start: calc((100% - max(100%, var(--glass-size-hit-target))) / 2);
    box-sizing: border-box;
    inline-size: max(100%, var(--glass-size-hit-target));
    block-size: max(100%, var(--glass-size-hit-target));
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    opacity: 0;
    cursor: pointer;
  }
  :host(:state(disabled)) .control {
    cursor: default;
  }
  /* The focus ring goes around the well, not around the larger hit area. */
  .base:has(.control:focus-visible) {
    outline: auto;
    outline-offset: calc(var(--glass-width-stroke) * 2);
  }
  /* The Apple ring (G12a-b): the same declarations as focusRingStyles, whose selector hits the unseen button. */
  :host(:state(focus-ring-apple)) .base:has(.control:focus-visible) {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }

  /* In a low window (a phone on its side) the picker keeps its size, so its colours stay large enough to touch, and scrolls. What is
     taken off the window is the padding of the popover, the well and the arrow. The scroll box reaches into the padding, so it does not
     cut off a focus ring or a thumb at the edge. */
  /* glass-allow-value: a media query cannot read a token; the whole picker with its well is a little lower than this on iOS */
  @media (max-height: 520px) {
    .picker {
      box-sizing: content-box;
      margin: calc(-1 * var(--glass-space-content));
      padding: var(--glass-space-content);
      /* glass-allow-value: the height of the window, there is no token for it */
      max-block-size: calc(100dvh - 2 * var(--glass-space-content) - 2 * var(--glass-size-field-height));
      max-inline-size: none;
      border-radius: var(--glass-radius-popover);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }
  /* As wide as its own token in the popover, and the whole width of a sheet. */
  .popover[data-glass-presentation='sheet'] .picker {
    inline-size: 100%;
  }

  :host(:state(more-contrast)) .base {
    outline: var(--_strong) solid var(--glass-color-label);
  }
  :host(:state(more-contrast)) .base:has(.control:focus-visible) {
    outline: auto;
  }
  @media (forced-colors: active) {
    .base {
      outline: var(--glass-width-separator) solid ButtonText;
    }
    :host(:state(open)) .base {
      outline-color: Highlight;
    }
    :host(:state(disabled)) .base {
      outline-color: GrayText;
    }
    .base:has(.control:focus-visible),
    :host(:state(focus-ring-apple)) .base:has(.control:focus-visible) {
      outline: var(--glass-width-focus-ring) solid Highlight;
    }
  }
`;
