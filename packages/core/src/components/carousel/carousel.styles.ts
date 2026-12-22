import { css } from 'lit';

/**
 * Styles of `glass-carousel` (S15). The shelf is one `glass-scroll-view` (the scroller) that holds a flex track of slides.
 * Scroll snap sits on the scroller, the snap alignment on each slide. Only logical properties are used, so right-to-left
 * (start at the right, buttons and chevrons mirrored) needs no extra rule.
 *
 * Sizes: `--glass-carousel-item-size` (the inline size of one slide), `--glass-carousel-gap` and `--glass-carousel-inset`
 * (the space before the first and after the last slide, also the scroll padding) are public. Their defaults are the
 * carousel tokens, which differ per platform. The private copies (`--_item-size`, `--_gap`, `--_inset`) are what the rules read.
 */
export const carouselStyles = css`
  :host {
    --_item-size: var(--glass-carousel-item-size, var(--glass-size-carousel-item-size));
    --_gap: var(--glass-carousel-gap, var(--glass-space-carousel-gap));
    --_inset: var(--glass-carousel-inset, var(--glass-space-carousel-inset));
    display: block;
    position: relative;
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }

  /* The scroller: a scroll view without an edge effect. Snap is mandatory on the inline axis; the scroll padding keeps the
     snapped slide the inset away from the edge, like the content margins around it. */
  .scroller {
    display: block;
    inline-size: 100%;
    box-sizing: border-box;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: var(--_inset);
    overscroll-behavior-inline: contain;
  }
  :host(:state(snap-none)) .scroller {
    scroll-snap-type: none;
  }

  /* The track is as wide as its slides (at least the scroller), with the inset before the first and after the last. */
  .track {
    display: flex;
    flex-direction: row;
    align-items: stretch;
    gap: var(--_gap);
    box-sizing: border-box;
    min-inline-size: 100%;
    inline-size: max-content;
    padding-inline: var(--_inset);
  }

  .slide {
    flex: none;
    box-sizing: border-box;
    inline-size: var(--_item-size);
    max-inline-size: 100%;
    scroll-snap-align: start;
  }
  :host(:state(snap-center)) .slide {
    scroll-snap-align: center;
  }
  :host(:state(snap-none)) .slide {
    scroll-snap-align: none;
  }
  .slide ::slotted(*) {
    box-sizing: border-box;
    max-inline-size: 100%;
  }

  /* The app's own link or button inside a slide: the browser scrolls it into view on focus, and the snap and the padding
     above keep it clear of the edge. Nothing to do here. */

  /* ------------------------------------------------------------------------------------------------------------------
     BUTTON LOOK (previous and next). Everything that makes the round chevron buttons look the way they do is in this
     block, so a different look (a glass surface, a plain chevron) replaces only this block. The rules above and the
     visibility rules below do not depend on it.
     ------------------------------------------------------------------------------------------------------------------ */
  .button {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: var(--glass-size-carousel-button-size);
    block-size: var(--glass-size-carousel-button-size);
    padding: 0;
    margin: 0;
    border: var(--glass-width-separator) solid var(--glass-color-separator);
    border-radius: var(--glass-radius-capsule);
    background-color: var(--glass-color-background-secondary);
    color: var(--glass-color-label);
    box-shadow: var(--glass-shadow-tooltip);
    font: inherit;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }
  .button glass-tabler-icon {
    --glass-icon-text-size: var(--glass-font-body-size);
    pointer-events: none;
  }
  /* Disabled (at an end): a quieter chevron. Not the opacity: the fade of the visibility below owns it. */
  .button[aria-disabled='true'] {
    color: var(--glass-color-label-tertiary);
    cursor: default;
  }
  :host(:state(more-contrast)) .button {
    border-color: var(--glass-color-label-tertiary);
  }
  @media (forced-colors: active) {
    .button {
      forced-color-adjust: none;
      border-color: ButtonText;
      background-color: ButtonFace;
      color: ButtonText;
      box-shadow: none;
    }
    .button[aria-disabled='true'] {
      border-color: GrayText;
      color: GrayText;
    }
  }
  /* ---------------------------------------- end of the BUTTON LOOK block ---------------------------------------- */

  /* The round button is smaller than the hit target (44 on iOS): ::after grows the area that takes the press. The button is
     positioned (below), so the box is centred with auto margins, in either text direction. */
  .button::after {
    content: '';
    position: absolute;
    inset: 0;
    margin: auto;
    inline-size: max(100%, var(--glass-size-hit-target));
    block-size: max(100%, var(--glass-size-hit-target));
  }

  /* Where the buttons sit: centred on the block axis, over the first and last slide, half an inset in from the edge. */
  .button {
    position: absolute;
    inset-block: 0;
    margin-block: auto;
    z-index: 1;
  }
  .button.previous {
    inset-inline-start: calc(var(--_inset) / 2);
  }
  .button.next {
    inset-inline-end: calc(var(--_inset) / 2);
  }

  /* Visibility. Always: shown. Automatic (macOS): hidden until the pointer is over the carousel or the focus is inside it. The
     fade is run by the component (enter and exit of the motion map), which writes the opacity of the button itself. The hidden
     buttons stay in the tab order (focusing one shows it) but take no pointer events, so they never cover a slide. */
  :host(:state(controls-automatic)) .button {
    opacity: 0;
  }
  :host(:state(controls-automatic):not(:state(controls-visible))) .button {
    pointer-events: none;
  }

  /* The focus ring of the scroller (the carousel as a tab stop): the browser's own, or Apple's through focusRingStyles. */
  .scroller:focus-visible {
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
  }
`;
