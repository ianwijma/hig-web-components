import { css } from 'lit';

/**
 * Styles of `glass-search-tab`, added after the styles of the tab item (the icon, the selected capsule, the press and
 * focus looks). Collapsed it is a circle with the icon only; the label is read but not drawn. Expanded, the icon and
 * label give way to the `<search>` box with the field. In a bar the bar draws the glass circle and sizes the slot; a
 * standalone tab draws its own and gets its width from `--glass-tab-bar-expand` (0 to 1), the channel the morph writes.
 * Only logical properties are used.
 */
export const searchTabStyles = css`
  :host {
    position: relative;
    flex: 1 1 0;
    min-inline-size: 0;
  }
  /* The label names the tab and is not drawn. */
  .label {
    position: absolute;
    /* glass-allow-value: a visually hidden box is one pixel, as everywhere (the label of the badge does the same) */
    inline-size: 1px;
    /* glass-allow-value: same visually hidden box, second side */
    block-size: 1px;
    /* glass-allow-value: same visually hidden box, the negative margin keeps it out of the layout */
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    opacity: 1;
  }

  /* A standalone tab: its own glass circle that grows to the width the app gives it. */
  :host(:state(standalone)) {
    display: inline-flex;
    flex: none;
    box-sizing: border-box;
    --_glass-search-size: var(--glass-size-tab-bar-height);
    inline-size: calc(
      var(--_glass-search-size) +
        (var(--glass-search-tab-inline-size, 100%) - var(--_glass-search-size)) * var(--glass-tab-bar-expand, 0)
    );
    min-inline-size: var(--_glass-search-size);
    max-inline-size: 100%;
    padding: var(--glass-space-tab-bar-padding);
    border-radius: var(--glass-radius-capsule);
  }
  .surface {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  /* Everything above the surface. */
  .base,
  .search {
    position: relative;
  }

  /* Expanded: the field is the content. The icon box stays for the name and the focus ring but is not drawn. */
  :host(:state(expanded)) .base {
    position: absolute;
    /* glass-allow-value: a visually hidden box is one pixel, as everywhere */
    inline-size: 1px;
    /* glass-allow-value: same visually hidden box, second side */
    block-size: 1px;
    min-block-size: 0;
    /* glass-allow-value: same visually hidden box, the negative margin keeps it out of the layout */
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .search {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    box-sizing: border-box;
    min-inline-size: 0;
    padding-inline: var(--glass-space-tab-item-gap);
  }
  .search[hidden] {
    display: none;
  }
  slot[name='field'] {
    display: contents;
  }
  ::slotted([slot='field']) {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  /* Increase Contrast: a strong line around a standalone circle. */
  :host(:state(more-contrast):state(standalone)) {
    outline: var(--glass-width-stroke) solid var(--glass-color-label);
    outline-offset: calc(var(--glass-width-stroke) * -1);
  }

  /* Forced colours: no glass, a plain framed circle. */
  @media (forced-colors: active) {
    .surface {
      display: none;
    }
    :host(:state(standalone)) {
      border: var(--glass-width-stroke) solid ButtonText;
      background: ButtonFace;
    }
  }
`;
