import { css } from 'lit';

/**
 * Styles of `glass-tree`, on top of the ones of the list, which set the look of the rows for the list style and the platform. A tree has
 * no sections, so the tree itself draws the box a section would draw (grouped and inset grouped). macOS draws no lines between the rows,
 * like its outline views; iOS draws the ones of a list.
 */
export const treeStyles = css`
  .box {
    box-sizing: border-box;
    margin-inline: var(--_glass-list-box-inset, 0);
    overflow: hidden;
    background-color: var(--_glass-list-box-bg, transparent);
    border: var(--_glass-list-box-border, 0) solid var(--glass-color-label-tertiary);
    border-radius: var(--_glass-list-box-radius, 0);
  }
  :host(:state(platform-macos)),
  :host(:state(platform-macos):state(variant-plain)) {
    --_glass-row-sep-main: 0;
    --_glass-row-sep-row: 0;
  }
`;
