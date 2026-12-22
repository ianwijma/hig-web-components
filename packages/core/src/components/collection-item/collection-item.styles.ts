import { css } from 'lit';

/**
 * Styles of `glass-collection-item`. The item is a box that holds the app's content (an image, a card, anything). Only
 * logical properties are used.
 *
 * The collection sets private custom properties that the item reads (they inherit through the flat tree): the macOS
 * selection fill and text colour (`--_glass-collection-selection-bg`, `--_glass-collection-selection-text`), grey while the
 * collection or the window is not active, accent while it is. An item outside a collection uses the fallbacks.
 *
 * `content-visibility: auto` lets the browser skip the layout and paint of items that are off screen, which keeps a
 * collection of thousands of items responsive (S13-g). Paint containment clips an outside focus ring, so the ring is drawn
 * inside the item.
 *
 * The look of a selected item is the one block below marked SELECTED LOOK: it is the only place that knows it (S15 OC-6).
 */
export const collectionItemStyles = css`
  :host {
    display: block;
    position: relative;
    box-sizing: border-box;
    min-inline-size: 0;
    content-visibility: auto;
    contain-intrinsic-size: auto var(--glass-collection-item-min-size, var(--glass-size-collection-item-min-size));
    border-radius: var(--glass-radius-small);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    font-weight: var(--glass-font-body-weight);
    letter-spacing: var(--glass-font-body-tracking);
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
    -webkit-tap-highlight-color: transparent;
    cursor: default;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(selectable)) {
    user-select: none;
    -webkit-user-select: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  .base {
    box-sizing: border-box;
    block-size: 100%;
    border-radius: inherit;
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /* The place of the "more" button of a reorderable collection: the top trailing corner, above the content. */
  .more {
    position: absolute;
    inset-block-start: calc(var(--glass-font-footnote-size) / 2);
    inset-inline-end: calc(var(--glass-font-footnote-size) / 2);
    z-index: 1;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /*
   * more-button="automatic": the button shows on hover, on focus inside the item (the item itself with the keyboard, or the button)
   * and while its menu is open; on a device that cannot hover it is always there. "always" keeps it shown (state more-always).
   * Hidden by opacity only, so a pointer that reaches the item finds it and it keeps its box.
   */
  :host(:not(:state(more-always))) .more {
    opacity: 0;
  }
  :host(:not(:state(more-always)):hover) .more,
  :host(:not(:state(more-always)):focus-within) .more,
  :host(:not(:state(more-always)):state(menu-open)) .more,
  :host(:not(:state(more-always)):state(lifted)) .more {
    opacity: 1;
  }
  @media (hover: none) {
    :host(:not(:state(more-always))) .more {
      opacity: 1;
    }
  }
  :host(:state(state-motion-off)) .more {
    transition: none;
  }

  /* A drag holds the item: it is scaled up with a shadow, above the others. The collection moves it (scale and translate). */
  :host(:state(lifted)) {
    z-index: 2;
    cursor: grabbing;
    box-shadow: var(--glass-shadow-collection-lift);
    -webkit-user-select: none;
    user-select: none;
  }
  @media (forced-colors: active) {
    :host(:state(lifted)) {
      outline: var(--glass-width-focus-ring) solid CanvasText;
    }
  }

  /*
   * ===== SELECTED LOOK (S15 OC-6, provisional) =====
   * iOS (Photos): a round accent badge with a checkmark in the bottom trailing corner.
   * macOS (Finder): an accent rounded highlight behind the item, grey while the collection or the window is not active.
   * Swap the look by changing only this block (and the .selection element of the template, if the shape needs it).
   */
  :host(:state(platform-macos)) .base {
    padding: calc(var(--glass-space-collection-gap) / 3);
  }
  :host(:state(platform-macos):state(selected)) .base {
    border-radius: var(--glass-radius-medium);
    background-color: var(--_glass-collection-selection-bg, var(--glass-color-accent));
    color: var(--_glass-collection-selection-text, var(--glass-color-selection-text));
  }
  .selection {
    display: none;
    position: absolute;
    inset-block-end: calc(var(--glass-font-footnote-size) / 2);
    inset-inline-end: calc(var(--glass-font-footnote-size) / 2);
    box-sizing: border-box;
    align-items: center;
    justify-content: center;
    inline-size: var(--glass-font-body-line-height);
    block-size: var(--glass-font-body-line-height);
    border-radius: var(--glass-radius-capsule);
    background-color: var(--glass-color-accent);
    color: var(--glass-color-selection-text);
    box-shadow: 0 0 0 var(--glass-width-stroke) var(--glass-color-selection-text);
    opacity: 1;
    pointer-events: none;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  :host(:state(platform-ios):state(selected)) .selection {
    display: flex;
  }
  @starting-style {
    :host(:state(platform-ios):state(selected)) .selection {
      opacity: 0;
    }
  }
  /* The motion setting of the collection says none (the item itself cannot see it): no transition. */
  :host(:state(state-motion-off)) .selection,
  :host(:state(state-motion-off)) .base {
    transition: none;
  }
  /* Forced colours: the selection is the system highlight, on every platform. */
  @media (forced-colors: active) {
    :host(:state(selected):state(platform-macos)) .base {
      forced-color-adjust: none;
      background-color: Highlight;
      color: HighlightText;
    }
    .selection {
      forced-color-adjust: none;
      background-color: Highlight;
      color: HighlightText;
    }
  }
  /* ===== end of SELECTED LOOK ===== */

  /* The Apple focus ring (the \`focusRing\` setting), as in the shared ring: accent at 50 percent, outside and inside the item. */
  :host(:state(focus-ring-apple):focus-visible) {
    outline: none;
  }
  :host(:state(focus-ring-apple):focus-visible) .base {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple):focus-visible) .base {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
  }
`;
