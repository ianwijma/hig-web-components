import { css } from 'lit';

/**
 * Styles of `glass-rating` (S24): a row of stars, one native radio per star. Logical properties only, so right-to-left
 * mirrors the row by layout.
 *
 * Each star holds two icons: the outline one (always there) and the filled one. The filled one fades in over the outline
 * while the star is on (`.on`: at or below the value, or below the hovered star). Reduce Motion and `motion="none"` turn
 * the fade off.
 */
export const ratingStyles = css`
  :host {
    --_size: var(--glass-size-rating-star);
    --_gap: var(--glass-space-rating-star-gap);
    display: inline-block;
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

  .base {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--_gap);
  }

  /* One star: the radio, the outline star and the filled star in one cell. */
  .star {
    position: relative;
    display: inline-grid;
    place-items: center;
    box-sizing: border-box;
    inline-size: var(--_size);
    block-size: var(--_size);
    border-radius: 50%;
    cursor: pointer;
  }
  :host(:state(disabled)) .star {
    cursor: default;
  }
  :host(:state(readonly)) .star {
    cursor: default;
  }
  .icon {
    grid-area: 1 / 1;
    inline-size: var(--_size);
    block-size: var(--_size);
    pointer-events: none;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  .outline {
    color: var(--glass-color-label-secondary);
    opacity: 1;
  }
  .filled {
    color: var(--glass-color-accent);
    opacity: 0;
  }
  .star.on .filled {
    opacity: 1;
  }
  .star.on .outline {
    opacity: 0;
  }
  /* Reduce Motion and none: no fade, the fill is at once. */
  :host(:state(motion-reduced)) .icon,
  :host(:state(motion-none)) .icon {
    transition: none;
  }

  /* The native radio covers the star. It is transparent and takes pointer, focus and keys. */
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

  /* Touch: each star is a hit target of at least 44 x 44, centred on the star. The gap goes: the targets sit side by side. */
  @media (pointer: coarse) {
    .base {
      gap: 0;
    }
    .star {
      inline-size: max(var(--_size), var(--glass-size-hit-target));
      block-size: max(var(--_size), var(--glass-size-hit-target));
    }
  }

  /* Focus: the Apple ring (setting) on the star, else the browser ring on the radio. */
  :host(:state(focus-ring-apple)) .control:focus-visible {
    outline: none;
  }
  :host(:state(focus-ring-apple)) .star:has(.control:focus-visible) {
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }

  /* Increase Contrast: the empty star in the full label colour. */
  :host(:state(more-contrast)) .outline {
    color: var(--glass-color-label);
  }

  /* Forced colours: system colours only. Filled is Highlight, empty is ButtonText, disabled is GrayText, focus is an outline. */
  @media (forced-colors: active) {
    .icon,
    .star {
      forced-color-adjust: none;
    }
    .outline {
      color: ButtonText;
    }
    .filled {
      color: Highlight;
    }
    :host(:state(disabled)) {
      opacity: 1;
    }
    :host(:state(disabled)) .outline,
    :host(:state(disabled)) .filled {
      color: GrayText;
    }
    .control:focus-visible,
    :host(:state(focus-ring-apple)) .control:focus-visible {
      outline: var(--glass-width-focus-ring) solid CanvasText;
      outline-offset: calc(var(--glass-width-focus-ring) * -1);
    }
    :host(:state(focus-ring-apple)) .star:has(.control:focus-visible) {
      box-shadow: none;
    }
  }
`;
