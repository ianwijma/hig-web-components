import { css } from 'lit';

/**
 * Styles of `glass-tab-bar`: a column of the bar and, above it, the accessory (the DOM has the bar first, so the column
 * is reversed). The bar is a glass capsule with the items in a row. While the bar is minimised the host is a row: the
 * compact bar (a circle as wide as the bar is high) at the inline start and the accessory beside it.
 *
 * `--glass-tab-bar-minimise` (0 to 1, set by the bar while it animates and at rest) blends the width from the full width
 * to the compact one, so one custom property drives the shape. Only logical properties are used.
 */
export const tabBarStyles = css`
  :host {
    display: flex;
    flex-direction: column-reverse;
    align-items: center;
    gap: var(--glass-space-tab-bar-accessory-gap);
    box-sizing: border-box;
    --_glass-tab-bar-inline-size: var(--glass-tab-bar-inline-size, 100%);
    /* The compact bar is as wide as it is high, but never narrower than the hit target of its one tab plus the padding. */
    --_glass-tab-bar-compact-size: max(
      var(--glass-size-tab-bar-height),
      calc(var(--glass-size-hit-target) + 2 * var(--glass-space-tab-bar-padding))
    );
  }
  :host([hidden]) {
    display: none;
  }
  /* Minimised: the compact bar and the accessory side by side. */
  :host(:state(minimised)) {
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
  }

  .bar {
    position: relative;
    display: flex;
    flex: none;
    box-sizing: border-box;
    inline-size: calc(
      var(--_glass-tab-bar-inline-size) -
        (var(--_glass-tab-bar-inline-size) - var(--_glass-tab-bar-compact-size)) * var(--glass-tab-bar-minimise, 0)
    );
    max-inline-size: 100%;
    /* A minimum, not a fixed height: the label grows with the text size and the bar grows with it. */
    min-block-size: var(--glass-size-tab-bar-height);
    padding: var(--glass-space-tab-bar-padding);
    border-radius: var(--glass-radius-capsule);
    touch-action: pan-y;
  }
  /* The items that are not shown must not spill out of the compact capsule. */
  :host(:state(minimised)) .bar,
  :host(:state(animating)) .bar {
    overflow: hidden;
  }
  .surface {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  .items {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    align-items: stretch;
    min-inline-size: 0;
  }
  /* The assigned items are the flex children of the row. */
  slot:not([name]) {
    display: contents;
  }

  /* The glass highlight that follows the pointer while the user drags across the bar. */
  .lens {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-fill);
    box-shadow: inset 0 0 0 var(--glass-width-separator) var(--glass-color-separator);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  :host(:state(dragging)) .lens {
    opacity: 1;
  }

  /*
   * Search tab (S35). Only with a search tab (state has-search) the capsule and the search circle sit in one row, the
   * "tabs" box (the tablist). One progress p (0 to 1) is the larger of the minimise and the expand channel: it takes the
   * capsule from its full width down to the compact one. The search circle fills what is left, so it is the circle at p = 0
   * and the capsule of the field at p = 1. A minimised bar keeps the circle beside the compact capsule.
   */
  :host(:state(has-search)) .tabs {
    --_glass-search-size: var(--glass-size-tab-bar-height);
    display: flex;
    flex: none;
    align-items: stretch;
    gap: var(--glass-space-tab-bar-accessory-gap);
    box-sizing: border-box;
    inline-size: calc(
      var(--_glass-tab-bar-inline-size) -
        (
          var(--_glass-tab-bar-inline-size) -
            (var(--_glass-tab-bar-compact-size) + var(--glass-space-tab-bar-accessory-gap) + var(--_glass-search-size))
        ) * var(--glass-tab-bar-minimise, 0)
    );
    max-inline-size: 100%;
  }
  :host(:state(has-search)) .bar {
    --_glass-bar-full: calc(100% - var(--_glass-search-size) - var(--glass-space-tab-bar-accessory-gap));
    --_glass-progress: max(var(--glass-tab-bar-minimise, 0), var(--glass-tab-bar-expand, 0));
    inline-size: calc(
      var(--_glass-bar-full) - (var(--_glass-bar-full) - var(--_glass-tab-bar-compact-size)) * var(--_glass-progress)
    );
  }
  :host(:state(search-expanded)) .bar,
  :host(:state(search-morphing)) .bar {
    overflow: hidden;
  }
  /* keep-tabs: the tabs keep their size, the capsule is as wide as they are and the search capsule takes the rest. */
  :host(:state(search-keep)) .bar {
    flex: 0 1 auto;
    inline-size: auto;
    min-inline-size: 0;
  }
  :host(:state(search-keep)) slot:not([name])::slotted(*) {
    flex: 0 0 auto;
  }
  .search {
    position: relative;
    display: flex;
    flex: 1 1 0;
    box-sizing: border-box;
    min-inline-size: var(--_glass-search-size, var(--glass-size-tab-bar-height));
    min-block-size: var(--glass-size-tab-bar-height);
    padding: var(--glass-space-tab-bar-padding);
    border-radius: var(--glass-radius-capsule);
  }
  .search-surface {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  slot[name='search'] {
    display: contents;
  }

  .accessory {
    box-sizing: border-box;
    inline-size: var(--_glass-tab-bar-inline-size);
    max-inline-size: 100%;
    min-inline-size: 0;
  }
  :host(:not(:state(has-accessory))) .accessory {
    display: none;
  }
  :host(:state(minimised)) .accessory {
    flex: 1 1 0;
    inline-size: auto;
  }

  /* Increase Contrast: a strong line around the bar and the lens. */
  :host(:state(more-contrast)) .bar,
  :host(:state(more-contrast)) .search {
    outline: var(--glass-width-stroke) solid var(--glass-color-label);
    outline-offset: calc(var(--glass-width-stroke) * -1);
  }
  :host(:state(more-contrast)) .lens {
    box-shadow: inset 0 0 0 var(--glass-width-stroke) var(--glass-color-label);
  }

  /* Forced colours: no glass, a plain framed bar. */
  @media (forced-colors: active) {
    .surface,
    .search-surface {
      display: none;
    }
    .bar,
    .search {
      border: var(--glass-width-stroke) solid ButtonText;
      background: ButtonFace;
    }
    .lens {
      background: transparent;
      box-shadow: none;
      border: var(--glass-width-stroke) solid Highlight;
    }
  }
`;
