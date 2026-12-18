import { css } from 'lit';

/**
 * Styles of `glass-menu` on top of the base styles (layer, panel). The body padding, the width and the radius come from the
 * menu tokens (iOS: 238 wide, radius 34, 10 above and below, 16 at the sides; macOS: radius 12, 5 and 12, as wide as the
 * items, at least the kit width). There is no arrow, so the host margin of the layer is the plain gap.
 *
 * A submenu (`:state(submenu)`) overrides the layer's `end` placement, which centres on the anchor, with the top edge at its
 * item. macOS: the submenu sits beside its parent menu, overlapping it a little. iOS: it lays over its parent menu, with the
 * same left edge as the parent (the item sits inside the parent's padding) and the parent dims behind it (`:state(covered)`).
 * The side is physical (an anchor() inset on the side picked with :dir()), like the layer's own rules.
 */
export const menuStyles = css`
  :host {
    --glass-popover-padding: var(--glass-space-menu-block) var(--glass-space-menu-inline);
    /* glass-allow-value: the viewport is the limit of a menu, as in the popover base */
    --glass-popover-max-inline-size: calc(100vw - 2 * var(--glass-space-bar-gap));
    inline-size: max-content;
    min-inline-size: var(--glass-size-menu-width);
    /* Set on every menu, so a submenu does not inherit the column of its parent (see has-toggle below). */
    --_glass-menu-check: none;
  }
  :host(:state(platform-ios)) {
    inline-size: var(--glass-size-menu-width);
  }
  .panel {
    border-radius: var(--glass-radius-menu);
  }
  .surface {
    --glass-material-shadow: var(--glass-shadow-menu);
  }
  .body {
    display: block;
  }
  .menu {
    display: block;
    box-sizing: border-box;
    /* glass-allow-value: the viewport is the limit of a menu; a taller menu scrolls */
    max-block-size: calc(100dvh - 2 * var(--glass-space-bar-gap) - 2 * var(--glass-space-menu-block));
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
    outline: none;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /* Every row of a macOS menu keeps the checkmark column while the menu holds a toggle item (read by the items). */
  :host(:state(has-toggle)) {
    --_glass-menu-check: flex;
  }
  /* iOS: the parent menu dims behind its open submenu. */
  :host(:state(covered):state(platform-ios)) .menu {
    opacity: var(--glass-opacity-disabled);
  }

  /* Submenu: the top edge at its item. The layer centres an 'end' popover on the anchor ('align-self: anchor-center'). */
  :host(:state(submenu)[data-glass-presentation='popover'][data-glass-anchored][data-glass-placement='end']) {
    align-self: auto;
    margin: 0;
    position-try-fallbacks: flip-block;
  }
  :host(:state(submenu):state(platform-macos)[data-glass-presentation='popover'][data-glass-anchored][data-glass-placement='end']) {
    position-try-fallbacks: flip-inline, flip-block, flip-block flip-inline;
  }
  /* macOS, left to right: beside the parent menu. The item ends menu-inline inside the parent, so the submenu starts that far
     right of the item, less a small overlap (the block padding). */
  :host(:state(submenu):state(platform-macos)[data-glass-presentation='popover']:dir(ltr)[data-glass-anchored][data-glass-placement='end']) {
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    top: anchor(top);
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    left: calc(anchor(right) + var(--glass-space-menu-inline) - var(--glass-space-menu-block));
  }
  :host(:state(submenu):state(platform-macos)[data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='end']) {
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    top: anchor(top);
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    right: calc(anchor(left) + var(--glass-space-menu-inline) - var(--glass-space-menu-block));
  }
  /* iOS: over the parent menu. Its left (or right) edge is the parent's: the item's edge less the parent's inline padding. */
  :host(:state(submenu):state(platform-ios)[data-glass-presentation='popover']:dir(ltr)[data-glass-anchored][data-glass-placement='end']) {
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    top: anchor(top);
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    left: calc(anchor(left) - var(--glass-space-menu-inline));
    transform-origin: 50% 0;
  }
  :host(:state(submenu):state(platform-ios)[data-glass-presentation='popover']:dir(rtl)[data-glass-anchored][data-glass-placement='end']) {
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    top: anchor(top);
    /* glass-allow-value: the side is already picked from :dir(), so it must be physical */
    right: calc(anchor(right) - var(--glass-space-menu-inline));
    transform-origin: 50% 0;
  }
`;
