import { css } from 'lit';

/**
 * Styles of `glass-swipe-actions`. The element fills the box of its row (the row places the `swipe-actions` slot over its
 * whole box, behind the row). Two sides sit at the two inline edges: `leading` (inline-start) and `trailing` (inline-end).
 * The row moves aside and uncovers them. Only logical properties are used.
 *
 * Each side is a grid with one column per action. The first action is the outermost: it is the first column, placed at the
 * edge, and it takes the room that a long swipe adds (the `--_reveal-*` minimum width), so it grows to fill the revealed
 * width. The trailing side is laid out against the inline direction (and the actions are turned back), so its first column
 * is at the end. While a full swipe is armed (custom state `full-swipe`) the other columns of both sides have no width.
 *
 * The buttons are filled and square, as tall as the row. `glass-button` draws its look from private custom properties
 * (`--_fill`, `--_radius`, `--_color`) that an outer rule can set, so the actions are filled here.
 */
export const swipeActionsStyles = css`
  :host {
    /* The direction of the text, set back on the actions of the trailing side (it is laid out against it). */
    --_dir: ltr;
    --_dir-flip: rtl;
    --_swipe-fill: var(--glass-color-accent-solid);
    display: block;
    box-sizing: border-box;
    position: relative;
    block-size: 100%;
    inline-size: 100%;
    overflow: hidden;
    font-family: var(--glass-font-sans);
  }
  :host(:dir(rtl)) {
    --_dir: rtl;
    --_dir-flip: ltr;
  }
  :host([hidden]) {
    display: none;
  }
  .side {
    position: absolute;
    inset-block: 0;
    display: flex;
    inline-size: max-content;
    box-sizing: border-box;
  }
  .side[hidden] {
    display: none;
  }
  /* A selectable list only (the closed sides are inert there): at rest they are behind the row, so nothing shows them as text of the option. */
  :host(:not(:state(moved))) .side[inert] {
    visibility: hidden;
  }
  .leading {
    inset-inline-start: 0;
    min-inline-size: var(--_reveal-leading, 0);
  }
  .trailing {
    inset-inline-end: 0;
    min-inline-size: var(--_reveal-trailing, 0);
  }
  /* One column per action. The trailing side is laid out against the text direction, so its first action is at the end. */
  .actions {
    display: grid;
    flex: 1 1 auto;
    grid-auto-flow: column;
    grid-template-columns: minmax(max-content, 1fr);
    grid-auto-columns: max-content;
    align-items: stretch;
  }
  .trailing .actions {
    direction: var(--_dir-flip);
  }
  ::slotted(*) {
    direction: var(--_dir);
    box-sizing: border-box;
    min-inline-size: var(--glass-size-swipe-action-min-width);
    overflow: hidden;
  }
  /* A full swipe is armed: the outermost action (the first column) fills the revealed width, the other columns have no width. */
  :host(:state(full-swipe)) .actions {
    grid-auto-columns: 0;
  }
  :host(:state(full-swipe)) ::slotted(*) {
    min-inline-size: 0;
  }
  :host(:state(full-swipe)) ::slotted(button) {
    padding-inline: 0;
  }
  /*
   * glass-button: filled and square. The look reads --_fill, --_fill-hover, --_fill-pressed, --_radius and --_color from its own
   * host; a rule of the outer tree beats its :host rules. The label style and the padding follow the swipe tokens.
   */
  ::slotted(glass-button) {
    display: flex;
    --_swipe-fill-hover: color-mix(in srgb, var(--_swipe-fill) 88%, var(--glass-color-label));
    --_swipe-fill-pressed: color-mix(in srgb, var(--_swipe-fill) 76%, var(--glass-color-label));
    --_radius: 0;
    --_fill: var(--_swipe-fill);
    --_fill-hover: var(--_swipe-fill-hover);
    --_fill-pressed: var(--_swipe-fill-pressed);
    /* glass-allow-value: the label on a filled action is white in both colour schemes, like the filled button; there is no token for it */
    --_color: white;
    --glass-space-button-inline: var(--glass-space-swipe-action-inline);
    --glass-space-button-gap: var(--glass-space-swipe-action-gap);
    --glass-font-button-label-size: var(--glass-font-subheadline-size);
    --glass-font-button-label-line-height: var(--glass-font-subheadline-line-height);
    --glass-font-button-label-tracking: var(--glass-font-subheadline-tracking);
  }
  ::slotted(glass-button:state(role-destructive)) {
    --_swipe-fill: var(--glass-color-red-solid);
  }
  /* A native button: the same look, icon above the label. */
  ::slotted(button) {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--glass-space-swipe-action-gap);
    margin: 0;
    padding-block: 0;
    padding-inline: var(--glass-space-swipe-action-inline);
    border: 0;
    border-radius: 0;
    background: var(--_swipe-fill);
    /* glass-allow-value: the label on a filled action is white in both colour schemes, like the filled button; there is no token for it */
    color: white;
    font: inherit;
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    letter-spacing: var(--glass-font-subheadline-tracking);
    white-space: nowrap;
    cursor: default;
    appearance: none;
    -webkit-appearance: none;
  }
  ::slotted(button:focus-visible) {
    outline: auto;
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
  }
  ::slotted(button:disabled) {
    opacity: var(--glass-opacity-disabled);
    cursor: not-allowed;
  }
  /*
   * Increase Contrast (the media query): a native action gets what a glass-button has under Increase Contrast, a strong border and a
   * bold label. A glass-button follows the setting too (its own state). The \`contrast\` setting cannot reach a native button from here:
   * the element has no state for it (S14, open).
   */
  @media (prefers-contrast: more) {
    ::slotted(button) {
      border: var(--glass-width-stroke) solid var(--glass-color-label);
      /* glass-allow-value: Increase Contrast wants plain bold; no token has weight 700 for body text */
      font-weight: bold;
    }
  }
  @media (forced-colors: active) {
    ::slotted(button) {
      forced-color-adjust: none;
      background: ButtonFace;
      color: ButtonText;
      border: var(--glass-width-stroke) solid ButtonText;
    }
  }
`;
