import { css } from 'lit';

/**
 * Styles of `glass-list`. The list draws almost nothing itself: it sets private custom properties (`--_glass-list-*`,
 * `--_glass-row-*`) for the list style and the platform, and the sections and rows inside it read them, because custom
 * properties inherit through the light DOM. Only logical properties are used.
 *
 * - plain: no box, a sticky headline header, lines between rows (full width on macOS, from the title on iOS).
 * - grouped: sections in boxes on the grouped background (full width on iOS, rounded and inset on macOS), a small header.
 * - inset grouped: the boxes are rounded and inset on both platforms.
 *
 * The last row of a section (or of the list) has no line under it. Under Increase Contrast and Reduce Transparency the
 * lines use the tertiary label colour and the boxes get a border (S04-a).
 */
export const listStyles = css`
  :host {
    --_glass-list-bg: var(--glass-color-background);
    --_glass-list-box-bg: transparent;
    /*
     * The opaque fill behind a row: a row with swipe actions paints it, so the actions do not show through (S14). It is what the
     * row would show without actions. A row that is a child of the list sits on the list background; a row in a section sits on
     * the box of the section (set on the sections below), which is transparent in a plain list.
     */
    --_glass-row-bg: var(--_glass-list-bg);
    --_glass-row-bg-boxed: var(--_glass-list-bg);
    --_glass-list-box-radius: 0;
    --_glass-list-box-inset: 0;
    --_glass-list-box-border: 0;
    --_glass-list-section-gap: 0;
    --_glass-list-separator-color: var(--glass-color-separator);
    --_glass-row-sep-main: var(--glass-width-separator);
    --_glass-row-sep-row: 0;
    /* The plain header: a bold headline that sticks to the top of its section. */
    --_glass-list-header-position: sticky;
    --_glass-list-header-bg: var(--glass-color-background);
    --_glass-list-header-size: var(--glass-font-headline-size);
    --_glass-list-header-line-height: var(--glass-font-headline-line-height);
    --_glass-list-header-weight: var(--glass-font-headline-weight);
    --_glass-list-header-tracking: var(--glass-font-headline-tracking);
    --_glass-list-header-color: var(--glass-color-label);
    --_glass-list-header-transform: none;
    /* The selection of macOS: grey while the list or the window is not active, accent while it is. */
    --_glass-list-selection-bg: var(--glass-color-selection-inactive);
    --_glass-list-selection-text: var(--glass-color-label);
    display: block;
    box-sizing: border-box;
    background-color: var(--_glass-list-bg);
  }
  :host([hidden]) {
    display: none;
  }
  :host(:focus-within:not(:state(window-inactive))) {
    --_glass-list-selection-bg: var(--glass-color-accent);
    --_glass-list-selection-text: var(--glass-color-selection-text);
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  /* The rows of a section sit on its box (the custom property inherits through the slot into the section's rows). */
  ::slotted(glass-list-section) {
    --_glass-row-bg: var(--_glass-row-bg-boxed);
  }
  /* macOS plain: the line runs under the whole row, not from the title. */
  :host(:state(platform-macos):state(variant-plain)) {
    --_glass-row-sep-main: 0;
    --_glass-row-sep-row: var(--glass-width-separator);
  }
  /* The headers of plain lists on macOS are the secondary label colour. */
  :host(:state(platform-macos):state(variant-plain)) {
    --_glass-list-header-color: var(--glass-color-label-secondary);
  }
  /* Grouped and inset grouped: boxes on the grouped background, a quiet header that scrolls away. */
  :host(:state(grouped)) {
    --_glass-list-bg: var(--glass-color-background-grouped);
    --_glass-list-box-bg: var(--glass-color-background-grouped-secondary);
    --_glass-row-bg-boxed: var(--glass-color-background-grouped-secondary);
    --_glass-list-section-gap: var(--glass-space-content);
    --_glass-list-header-position: static;
    --_glass-list-header-bg: transparent;
    --_glass-list-header-size: var(--glass-font-footnote-size);
    --_glass-list-header-line-height: var(--glass-font-footnote-line-height);
    --_glass-list-header-weight: var(--glass-font-footnote-weight);
    --_glass-list-header-tracking: var(--glass-font-footnote-tracking);
    --_glass-list-header-color: var(--glass-color-label-secondary);
    --_glass-list-header-transform: uppercase;
  }
  /* macOS grouped boxes: a headline header in the secondary label colour. */
  :host(:state(grouped):state(platform-macos)) {
    --_glass-list-header-size: var(--glass-font-headline-size);
    --_glass-list-header-line-height: var(--glass-font-headline-line-height);
    --_glass-list-header-weight: var(--glass-font-headline-weight);
    --_glass-list-header-tracking: var(--glass-font-headline-tracking);
    --_glass-list-header-transform: none;
  }
  :host(:state(boxed)) {
    --_glass-list-box-radius: var(--glass-radius-medium);
    --_glass-list-box-inset: var(--glass-space-content);
  }
  /* Increase Contrast and Reduce Transparency: the stronger line, and a border round the boxes. */
  :host(:state(more-contrast)),
  :host(:state(reduced-transparency)) {
    --_glass-list-separator-color: var(--glass-color-label-tertiary);
  }
  :host(:state(grouped):state(more-contrast)),
  :host(:state(grouped):state(reduced-transparency)) {
    --_glass-list-box-border: var(--glass-width-separator);
  }
`;
