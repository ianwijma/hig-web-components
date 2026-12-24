import { css } from 'lit';

/**
 * Styles of `glass-edit-menu` on top of the menu styles (S19). Only the iOS bar (`:state(bar)`) differs: a horizontal capsule, as
 * wide as its items and at least the kit width (232), 44 high, padded 0 / 4 / 0 / 20 (block / end / block / start, the kit
 * values of `--glass-space-edit-bar-*`). The vertical menu (macOS, and the expanded bar on iOS) is the plain menu.
 */
export const editMenuStyles = css`
  :host(:state(bar)) {
    inline-size: max-content;
    min-inline-size: var(--glass-size-edit-bar-width);
    /* top right bottom left, left to right: the end side is the right one */
    --glass-popover-padding: var(--glass-space-edit-bar-block) var(--glass-space-edit-bar-end) var(--glass-space-edit-bar-block)
      var(--glass-space-edit-bar-start);
  }
  :host(:state(bar):dir(rtl)) {
    --glass-popover-padding: var(--glass-space-edit-bar-block) var(--glass-space-edit-bar-start) var(--glass-space-edit-bar-block)
      var(--glass-space-edit-bar-end);
  }
  :host(:state(bar)) .panel {
    border-radius: var(--glass-radius-edit-bar);
  }
  :host(:state(bar)) .menu {
    display: flex;
    flex-direction: row;
    align-items: center;
    min-block-size: var(--glass-size-edit-bar-height);
    max-block-size: none;
    overflow: visible;
  }
  :host(:state(bar)) ::slotted(glass-menu-item) {
    flex: none;
    white-space: nowrap;
  }
`;
