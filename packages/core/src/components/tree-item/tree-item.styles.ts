import { css } from 'lit';

/**
 * Styles of `glass-tree-item`, on top of the ones of the list row. The host holds the row and, below it, the items under it, so what the
 * list row does to its host (skipping what is off screen, the focus ring) is done to the row box here. The row starts with an indent of
 * one step per level, then the slot of the disclosure triangle, which is there for an item without children too, so the titles of one
 * level line up. Logical properties only, so right-to-left text needs no code.
 */
export const treeItemStyles = css`
  :host {
    content-visibility: visible;
    contain-intrinsic-block-size: none;
  }
  .row {
    min-block-size: var(--glass-size-table-row-height);
    padding-inline-start: calc(
      var(--glass-space-table-cell-inline) + (var(--_glass-tree-level, 1) - 1) * var(--glass-size-outline-indent)
    );
    content-visibility: auto;
    contain-intrinsic-block-size: auto var(--glass-size-table-row-height);
  }
  .main {
    padding-inline-end: var(--glass-space-table-cell-inline);
  }
  /* A macOS row is as high as its token: the padding of a list row would make the small one higher. */
  :host(:state(platform-macos)) .main {
    padding-block: 0;
  }
  /* The ring goes round the row, not round the items below it. It sits inside: the row box clips it outside. */
  :host(:focus-visible) {
    outline: none;
  }
  :host(:focus-visible) .row {
    outline: auto;
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
  }
  .toggle {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    align-self: stretch;
    inline-size: var(--glass-size-outline-indent);
    margin-inline-end: var(--glass-space-disclosure-gap);
    color: var(--glass-color-label-secondary);
  }
  /* A larger target on touch, centred on the triangle. The row box clips it, so it never reaches into the row above or below. */
  @media (pointer: coarse) {
    .toggle.operable::before {
      content: '';
      position: absolute;
      inset-inline-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      inset-block-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      inline-size: max(100%, var(--glass-size-hit-target));
      block-size: max(100%, var(--glass-size-hit-target));
    }
  }
  /* The same triangle as the outline view: the glyph reads these two properties of its box. */
  glass-disclosure-triangle {
    --glass-icon-size: var(--glass-size-outline-disclosure);
    --glass-icon-stroke-width: var(--glass-width-outline-disclosure-stroke);
  }
  :host(:state(selected):state(platform-macos)) .toggle {
    color: inherit;
  }
  .items {
    box-sizing: border-box;
  }
  .items[hidden] {
    display: none;
  }
  /* While the items open or close their height is the motion channel (px without a unit) and the overflow is cut. */
  .items[data-animating] {
    overflow: hidden;
    /* glass-allow-value: the motion channel is a plain number (px); 1px only gives it its unit */
    block-size: calc(var(--glass-tree-item-height, 0) * 1px);
  }
  @media (forced-colors: active) {
    .toggle {
      color: inherit;
    }
  }
`;
