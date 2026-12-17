import { css } from 'lit';

/**
 * Styles of `glass-scroll-view`.
 *
 * The host is the scroller. Its one shadow child is the `.stage`, which holds the `.edges` overlay and the `.content` (the
 * slot). The stage is as wide as the content (at least the scrollport), so the sticky overlay inside it can follow the
 * scrollport on the horizontal axis too: the containing block of a sticky box is its parent, and a plain block child of the
 * scroller is only as wide as the scrollport. (A grid cell would do the same, but WebKit does not stick grid items on the
 * inline axis in right-to-left text; a block does.) The overlay is `position: sticky` and as big as the scrollport. It has a
 * zero-height margin box (negative end margin), so it never adds scrollable overflow. Its size is written as `--_vw` and
 * `--_vh` by the component.
 *
 * Bands: `.edge.top`, `.bottom`, `.leading`, `.trailing` (logical, so right-to-left flips the sides). A band holds one
 * layer per blur step (`i`, soft) or draws the layer itself (`::before`, hard and Reduce Transparency) and a line (`::after`).
 * The opacity sits on the layers, not on the band: a parent with an opacity below 1 is a backdrop root and would
 * cut the blur off from the content behind it.
 */
export const scrollViewStyles = css`
  :host {
    --_edge: var(--glass-scroll-view-edge-size, var(--glass-size-scroll-edge));
    --_to-end: to right;
    --_to-start: to left;
    display: block;
    overflow: auto;
    position: relative;
    isolation: isolate;
    overscroll-behavior: auto;
    box-sizing: border-box;
    scrollbar-width: thin;
    scrollbar-color: var(--glass-color-label-tertiary) transparent;
  }
  :host(:dir(rtl)) {
    --_to-end: to left;
    --_to-start: to right;
  }
  :host([hidden]) {
    display: none;
  }

  /* A focused or scrolled-to element must not stop under a band: the scroll position keeps one band depth clear on every
     edge that can show a band (WCAG 2.4.11). These are normal :host rules, so a scroll-padding the app sets on the
     element wins. */
  :host(:state(edge-top)) {
    scroll-padding-block-start: var(--_edge);
  }
  :host(:state(edge-bottom)) {
    scroll-padding-block-end: var(--_edge);
  }
  :host(:state(edge-leading)) {
    scroll-padding-inline-start: var(--_edge);
  }
  :host(:state(edge-trailing)) {
    scroll-padding-inline-end: var(--_edge);
  }

  /* Scrollbars (S04-g). Overflow stays auto in every case: keyboard, wheel, touch and the tab stop keep working. */
  :host([scrollbar='auto']) {
    scrollbar-width: auto;
    scrollbar-color: auto;
  }
  :host([scrollbar='hidden']) {
    scrollbar-width: none;
  }
  :host([scrollbar='hidden'])::-webkit-scrollbar {
    display: none;
  }
  /* Browsers without scrollbar-color style the WebKit scrollbar. */
  @supports not (scrollbar-color: red blue) {
    :host(:not([scrollbar='auto']):not([scrollbar='hidden'])) {
      scrollbar-width: auto;
    }
    :host(:not([scrollbar='auto']):not([scrollbar='hidden']))::-webkit-scrollbar {
      inline-size: var(--glass-size-scrollbar-thin);
      block-size: var(--glass-size-scrollbar-thin);
      background: transparent;
    }
    :host(:not([scrollbar='auto']):not([scrollbar='hidden']))::-webkit-scrollbar-track {
      background: transparent;
    }
    :host(:not([scrollbar='auto']):not([scrollbar='hidden']))::-webkit-scrollbar-thumb {
      background: var(--glass-color-label-tertiary);
      border-radius: var(--glass-radius-capsule);
    }
    :host(:not([scrollbar='auto']):not([scrollbar='hidden']))::-webkit-scrollbar-corner {
      background: transparent;
    }
  }
  /* Forced colours: the system colours for the thin bar. A hidden bar stays hidden. Intent only: Chromium computes
     auto here whatever is authored, so no test can see this line. */
  @media (forced-colors: active) {
    :host {
      scrollbar-color: auto;
    }
  }

  /* Keyboard focus. The browser's ring is the default; the Apple ring (setting) is a soft outline inside the edge. */
  :host(:state(focus-ring-apple):focus-visible) {
    outline: var(--glass-width-focus-ring) solid color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
    outline-offset: calc(-1 * var(--glass-width-focus-ring));
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple):focus-visible) {
      outline-color: Highlight;
    }
  }

  /* As wide as the content (wrapping text still wraps at the scrollport), and at least as wide as the scrollport. */
  .stage {
    display: flow-root;
    inline-size: fit-content;
    min-inline-size: 100%;
  }
  .content {
    display: flow-root;
    position: relative;
    z-index: 0;
  }

  /* The overlay: the size of the scrollport, stuck to its corner, above the content, never in the way of a pointer. */
  .edges {
    /* glass-allow-value: until the component has measured the host, there is no padding to pull out of */
    --_pt: 0px;
    /* glass-allow-value: same, the inline start side */
    --_ps: 0px;
    /* glass-allow-value: same, the inline end side */
    --_pe: 0px;
    position: sticky;
    inset-block-start: calc(-1 * var(--_pt));
    inset-inline-start: calc(-1 * var(--_ps));
    inline-size: var(--_vw);
    /* The measured width is one measure behind when a classic scrollbar has just appeared: capped at the live width of the
       stage plus the padding it covers, the overlay never makes the view scroll sideways (and never loops the observer). */
    max-inline-size: calc(100% + var(--_ps) + var(--_pe));
    block-size: var(--_vh);
    /* The stage sits inside the padding of the host, the overlay covers the whole scrollport. The negative margins pull
       it out over the padding (--_pt, --_ps, --_pe are the padding of the host), so its margin box fits the stage: no
       scrollable overflow of its own, and the bands sit on the outer edges. The block margin box has no height. A sticky
       offset is measured from the content box of the scroller (Chromium, WebKit and Firefox agree), so the offsets are
       negative padding too. */
    margin-block-start: calc(-1 * var(--_pt));
    margin-block-end: calc(var(--_pt) - var(--_vh));
    margin-inline-start: calc(-1 * var(--_ps));
    /* The inline margins add up to minus the width: the overlay adds nothing to the width of the stage (its own width is
       one measure behind when a classic scrollbar has just appeared, and a definite width would hold the stage wide). The
       end margin is ignored in the layout of a block with a width, so it only counts in the size of the stage. */
    margin-inline-end: calc(var(--_ps) - var(--_vw));
    pointer-events: none;
    z-index: 1;
  }

  .edge {
    position: absolute;
    pointer-events: none;
    --_o: 0;
    --_line: 0 solid transparent;
    --_blur: var(--glass-material-scroll-edge-hard-blur);
    --_fill: var(--glass-material-scroll-edge-hard-fill);
  }
  .edge.top {
    inset-block-start: 0;
    inset-inline: 0;
    block-size: var(--_edge);
    --_inner: to bottom;
  }
  .edge.bottom {
    inset-block-end: 0;
    inset-inline: 0;
    block-size: var(--_edge);
    --_inner: to top;
  }
  .edge.leading {
    inset-inline-start: 0;
    inset-block: 0;
    inline-size: var(--_edge);
    --_inner: var(--_to-end);
  }
  .edge.trailing {
    inset-inline-end: 0;
    inset-block: 0;
    inline-size: var(--_edge);
    --_inner: var(--_to-start);
  }

  /* A band shows only while content is hidden past its edge. The fade is the one animation (Reduce Motion: the shared tokens). */
  :host(:state(overflow-top)) .edge.top,
  :host(:state(overflow-bottom)) .edge.bottom,
  :host(:state(overflow-start)) .edge.leading,
  :host(:state(overflow-end)) .edge.trailing {
    --_o: 1;
  }
  .edge i,
  .edge::before,
  .edge::after {
    opacity: var(--_o);
    transition: opacity var(--glass-motion-smooth-duration) var(--glass-motion-smooth-easing);
  }

  /* Soft: five blur layers, 1/16 to 1 of the soft radius, each fading out toward the inner side. */
  .edge i {
    position: absolute;
    inset: 0;
    --_fade: calc(100% - var(--_step) * 20%);
    -webkit-backdrop-filter: blur(var(--_radius));
    backdrop-filter: blur(var(--_radius));
    -webkit-mask-image: linear-gradient(var(--_inner), black 0%, transparent var(--_fade));
    mask-image: linear-gradient(var(--_inner), black 0%, transparent var(--_fade));
  }
  .edge i:nth-child(1) {
    --_step: 0;
    --_radius: calc(var(--glass-material-scroll-edge-soft-blur) / 16);
  }
  .edge i:nth-child(2) {
    --_step: 1;
    --_radius: calc(var(--glass-material-scroll-edge-soft-blur) / 8);
  }
  .edge i:nth-child(3) {
    --_step: 2;
    --_radius: calc(var(--glass-material-scroll-edge-soft-blur) / 4);
  }
  .edge i:nth-child(4) {
    --_step: 3;
    --_radius: calc(var(--glass-material-scroll-edge-soft-blur) / 2);
  }
  .edge i:nth-child(5) {
    --_step: 4;
    --_radius: var(--glass-material-scroll-edge-soft-blur);
  }

  /* Soft is the masked blur and nothing else (no wash). Only where the browser has no backdrop-filter at all, the blur
     layers show nothing, so the fill of the hard band fades out toward the inner side instead. */
  @supports not ((backdrop-filter: blur(0)) or (-webkit-backdrop-filter: blur(0))) {
    :host(:not(:state(reduced-transparency))) .edges[data-style='soft'] .edge::before {
      display: block;
      backdrop-filter: none;
      background: linear-gradient(var(--_inner), color-mix(in srgb, var(--_fill) 60%, transparent), transparent);
    }
  }

  /* The layer of hard and of Reduce Transparency, and the line on the inner side. Off until a mode asks for them. */
  .edge::before,
  .edge::after {
    content: '';
    position: absolute;
    display: none;
    box-sizing: content-box;
  }
  .edge::before {
    inset: 0;
    -webkit-backdrop-filter: blur(var(--_blur));
    backdrop-filter: blur(var(--_blur));
    background: var(--_fill);
  }
  .edges[data-style='hard'] .edge::before {
    display: block;
  }
  .edge::after {
    display: block;
  }
  .edge.top::after {
    inset-block-end: 0;
    inset-inline: 0;
    block-size: 0;
    border-block-end: var(--_line);
  }
  .edge.bottom::after {
    inset-block-start: 0;
    inset-inline: 0;
    block-size: 0;
    border-block-start: var(--_line);
  }
  .edge.leading::after {
    inset-inline-end: 0;
    inset-block: 0;
    inline-size: 0;
    border-inline-end: var(--_line);
  }
  .edge.trailing::after {
    inset-inline-start: 0;
    inset-block: 0;
    inline-size: 0;
    border-inline-start: var(--_line);
  }
  .edges[data-style='hard'] .edge {
    --_line: var(--glass-width-separator) solid var(--glass-material-scroll-edge-hard-stroke);
  }

  /* Reduce Transparency: one near-solid band instead of the blur steps; faded out for soft, solid for hard. */
  :host(:state(reduced-transparency)) .edge {
    --_blur: var(--glass-material-regular-blur-reduced);
    --_fill: var(--glass-material-regular-tint-reduced);
  }
  :host(:state(reduced-transparency)) .edge i {
    display: none;
  }
  :host(:state(reduced-transparency)) .edge::before {
    display: block;
  }
  :host(:state(reduced-transparency)) .edges[data-style='soft'] .edge::before {
    -webkit-mask-image: linear-gradient(var(--_inner), black 0%, transparent 100%);
    mask-image: linear-gradient(var(--_inner), black 0%, transparent 100%);
  }

  /* Increase Contrast: a strong line on the inner side of every visible band. */
  :host(:state(more-contrast)) .edges .edge {
    --_line: var(--glass-material-contrast-border-width) solid var(--glass-material-contrast-border);
  }

  /* Forced colours: no blur, no fill; a system-colour line shows that the view scrolls. */
  @media (forced-colors: active) {
    :host .edges[data-style] .edge i,
    :host .edges[data-style] .edge::before {
      display: none;
    }
    :host .edges[data-style] .edge {
      --_line: var(--glass-width-separator) solid CanvasText;
    }
  }
`;
