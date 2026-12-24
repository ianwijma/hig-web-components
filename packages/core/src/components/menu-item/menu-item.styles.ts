import { css } from 'lit';

/**
 * Styles of `glass-menu-item`. The row is a flex line ordered with `order`, so the two platforms share one DOM: the
 * checkmark column, the icon (leading on macOS, trailing on iOS), the label with its subtitle, the shortcut and the
 * chevron. Only logical properties are used, so right-to-left text needs no code.
 *
 * The menu sets two private custom properties that the item reads (they inherit through the light DOM): `--_glass-menu-check`
 * (`flex` while a macOS menu holds a toggle item: every row keeps the checkmark column).
 *
 * The highlight (hover on macOS, focus, the open submenu row) is a fill on the row. In forced colours it is an outline.
 */
export const menuItemStyles = css`
  :host {
    display: block;
    box-sizing: border-box;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-menu-item-font-size);
    line-height: var(--glass-menu-item-line-height);
    font-weight: var(--glass-menu-item-font-weight);
    outline: none;
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  .row {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-block-size: var(--glass-size-menu-item-height);
    padding-inline-start: var(--glass-space-menu-item-start);
    padding-inline-end: var(--glass-space-menu-item-end);
    border-radius: var(--glass-radius-menu-item);
    background-color: transparent;
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  :host(:state(has-subtitle)) .row {
    min-block-size: var(--glass-size-menu-item-height-subtitle);
    padding-block: var(--glass-space-menu-block);
  }
  :host(:state(destructive)) {
    color: var(--glass-color-red-text);
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  /* A menu that hides unavailable items (S19): not drawn, so not focusable, not in the accessibility tree. */
  :host(:state(menu-hidden)) {
    display: none;
  }

  /* The highlight: keyboard or pointer focus, the row of the open submenu, and hover on macOS (the pointer also focuses). */
  :host(:focus) .row,
  :host(:state(expanded)) .row,
  :host(:state(platform-macos):hover:not(:state(disabled))) .row {
    background-color: var(--glass-color-fill);
  }
  :host(:state(pressed):not(:state(disabled))) .row {
    background-color: var(--glass-color-fill-secondary);
  }
  /* macOS: the chosen row flashes before the menu closes. */
  :host(:state(flash)) .row {
    background-color: var(--glass-color-accent);
    color: var(--glass-color-selection-text);
    transition: none;
  }

  /* The checkmark column. iOS: only a checked row has it. macOS: the menu turns it on for every row while it holds a toggle item. */
  .check {
    display: none;
    flex: none;
    order: 0;
    align-items: center;
    justify-content: center;
    inline-size: var(--glass-size-menu-check-width);
    margin-inline-end: var(--glass-space-menu-item-gap);
  }
  :host(:state(platform-ios):state(checked)) .check {
    display: flex;
  }
  :host(:state(platform-macos)) .check {
    display: var(--_glass-menu-check, none);
  }
  :host(:state(checked)) .check {
    font-weight: var(--glass-font-body-weight-emphasized);
  }

  .icon {
    display: none;
    flex: none;
    align-items: center;
  }
  :host(:state(has-icon)) .icon {
    display: flex;
  }
  /* The kit puts the icon at the leading side on macOS and at the trailing side on iOS. */
  :host(:state(platform-macos)) .icon {
    order: 1;
    margin-inline-end: var(--glass-space-menu-item-gap);
  }
  :host(:state(platform-ios)) .icon {
    order: 3;
    margin-inline-start: var(--glass-space-menu-item-gap);
  }

  .content {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    order: 2;
    min-inline-size: 0;
  }
  .label {
    overflow-wrap: anywhere;
  }
  .subtitle {
    display: none;
    color: var(--glass-color-label-secondary);
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    font-weight: var(--glass-font-subheadline-weight);
    letter-spacing: var(--glass-font-subheadline-tracking);
  }
  :host(:state(has-subtitle)) .subtitle {
    display: block;
  }

  .shortcut {
    flex: none;
    order: 4;
    margin-inline-start: var(--glass-space-menu-item-gap);
    color: var(--glass-color-label-secondary);
    font-size: var(--glass-menu-shortcut-font-size);
    font-weight: var(--glass-menu-shortcut-font-weight);
  }
  .chevron {
    flex: none;
    order: 5;
    margin-inline-start: var(--glass-space-menu-item-gap);
    color: var(--glass-color-label-secondary);
  }

  /* The hidden button that invokes the target of commandfor. */
  .invoker {
    display: none;
  }

  /* The small and medium layouts of a section (iOS): the items are tiles in a row. */
  :host(:state(tile-small)),
  :host(:state(tile-medium)) {
    flex: 1 1 0;
    min-inline-size: 0;
  }
  :host(:state(tile-small)) .row,
  :host(:state(tile-medium)) .row {
    flex-direction: column;
    justify-content: center;
    min-block-size: var(--glass-size-menu-tile-height);
    padding: var(--glass-space-menu-tile-block) var(--glass-space-menu-tile-inline);
    gap: var(--glass-space-menu-tile-gap);
    border-radius: var(--glass-radius-menu-tile);
    background-color: var(--glass-color-fill-tertiary);
    text-align: center;
  }
  :host(:state(tile-small):focus) .row,
  :host(:state(tile-medium):focus) .row {
    background-color: var(--glass-color-fill);
  }
  /* A checked checkbox or radio tile (S10-n): the tile has an accent tint and the icon and label take the accent, since the
     checkmark column is not drawn in a tile. The destructive red wins over the accent for the label. */
  :host(:state(tile-small):state(checked)),
  :host(:state(tile-medium):state(checked)) {
    color: var(--glass-color-accent-text);
  }
  :host(:state(tile-small):state(checked):state(destructive)),
  :host(:state(tile-medium):state(checked):state(destructive)) {
    color: var(--glass-color-red-text);
  }
  :host(:state(tile-small):state(checked)) .row,
  :host(:state(tile-medium):state(checked)) .row {
    background-color: color-mix(in srgb, var(--glass-color-accent) 20%, transparent);
  }
  :host(:state(tile-small):state(checked):focus) .row,
  :host(:state(tile-medium):state(checked):focus) .row {
    background-color: color-mix(in srgb, var(--glass-color-accent) 32%, transparent);
  }
  :host(:state(tile-small)) .icon,
  :host(:state(tile-medium)) .icon {
    display: flex;
    order: 0;
    margin: 0;
  }
  :host(:state(tile-small)) .check,
  :host(:state(tile-medium)) .check,
  :host(:state(tile-small)) .shortcut,
  :host(:state(tile-medium)) .shortcut,
  :host(:state(tile-small)) .chevron,
  :host(:state(tile-medium)) .chevron {
    display: none;
  }
  :host(:state(tile-medium)) .content {
    flex: none;
    align-items: center;
    font-size: var(--glass-menu-tile-label-font-size);
    line-height: var(--glass-menu-tile-label-line-height);
    font-weight: var(--glass-menu-tile-label-font-weight);
  }
  /* Icon only: the label stays for assistive technology (visually hidden). */
  :host(:state(tile-small)) .content {
    position: absolute;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    inline-size: 1px;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    block-size: 1px;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (forced-colors: active) {
    :host(:focus) .row,
    :host(:state(expanded)) .row {
      outline: var(--glass-width-focus-ring) solid Highlight;
      outline-offset: calc(-1 * var(--glass-width-focus-ring));
    }
    :host(:state(flash)) .row {
      background-color: Highlight;
      color: HighlightText;
      forced-color-adjust: none;
    }
    /* A checked tile is filled with Highlight (an unchecked one is not), and its focus outline turns to HighlightText so it shows on the fill. */
    :host(:state(tile-small):state(checked)) .row,
    :host(:state(tile-medium):state(checked)) .row,
    :host(:state(tile-small):state(checked):focus) .row,
    :host(:state(tile-medium):state(checked):focus) .row {
      background-color: Highlight;
      color: HighlightText;
      forced-color-adjust: none;
    }
    :host(:state(tile-small):state(checked):focus) .row,
    :host(:state(tile-medium):state(checked):focus) .row {
      outline-color: HighlightText;
    }
    :host(:state(disabled)) {
      color: GrayText;
      opacity: 1;
    }
  }
`;
