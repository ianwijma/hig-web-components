import { css } from 'lit';

/**
 * Styles of `glass-list-row`. The row is a flex line: leading, then a main part (content, trailing, selection mark and
 * accessory) that carries the line under the row, so the line starts at the title like an iOS list. Only logical
 * properties are used, so right-to-left text needs no code.
 *
 * The list sets private custom properties that the row reads (they inherit through the light DOM): the line colour, the
 * width of the line under the main part or under the whole row (`--_glass-row-sep-main`, `--_glass-row-sep-row`) and the
 * selection fill and text colour of macOS. A row outside a list uses the fallbacks.
 *
 * `content-visibility: auto` lets the browser skip the layout and paint of rows that are off screen, which keeps a list
 * of thousands of rows responsive. Paint containment clips an outside focus ring, so the ring is drawn inside the row.
 */
export const listRowStyles = css`
  :host {
    display: block;
    box-sizing: border-box;
    content-visibility: auto;
    contain-intrinsic-block-size: auto var(--glass-size-row-height);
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
  /* The row grows in and out (S13): a fade, and where the browser can animate to auto, the height. */
  :host(:state(revealing)) {
    overflow: hidden;
  }
  @supports (block-size: calc-size(auto, size)) {
    :host(:state(revealing)) {
      block-size: calc-size(auto, size * var(--glass-list-row-reveal, 1));
    }
  }
  .row {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-block-size: var(--glass-size-row-height);
    padding-inline-start: var(--glass-space-row-inline);
    border-block-end: var(--_glass-row-sep-row, 0) solid var(--_glass-list-separator-color, var(--glass-color-separator));
    background-color: transparent;
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /* An action row (disclosure in a list without selection, S13-h): the box is a native button, reset to look like the box. */
  .action {
    inline-size: 100%;
    margin: 0;
    padding-block: 0;
    padding-inline-end: 0;
    border-block-start: 0;
    border-inline: 0;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: start;
    cursor: inherit;
    appearance: none;
    -webkit-appearance: none;
  }
  .action:disabled {
    cursor: not-allowed;
  }
  /* The browser ring is drawn inside the row: paint containment clips it outside. */
  .action:focus-visible {
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
  }
  :host(:state(focus-ring-apple)) .action:focus-visible {
    outline: none;
  }
  .leading {
    display: flex;
    flex: none;
    align-items: center;
  }
  ::slotted([slot='leading']) {
    margin-inline-end: var(--glass-space-row-gap);
  }
  .main {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    align-self: stretch;
    box-sizing: border-box;
    min-inline-size: 0;
    padding-block: var(--glass-space-row-block);
    padding-inline-end: var(--glass-space-row-inline);
    border-block-end: var(--_glass-row-sep-main, var(--glass-width-separator)) solid var(--_glass-list-separator-color, var(--glass-color-separator));
  }
  .content {
    flex: 1 1 auto;
    min-inline-size: 0;
  }
  .title {
    overflow-wrap: anywhere;
  }
  .subtitle {
    color: var(--glass-color-label-secondary);
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    letter-spacing: var(--glass-font-subheadline-tracking);
  }
  .trailing {
    display: flex;
    flex: none;
    align-items: center;
    color: var(--glass-color-label-secondary);
  }
  ::slotted([slot='trailing']),
  ::slotted([slot='accessory']) {
    margin-inline-start: var(--glass-space-row-gap);
  }
  .accessory {
    display: flex;
    flex: none;
    align-items: center;
  }
  .glyph,
  .mark {
    flex: none;
    margin-inline-start: var(--glass-space-row-gap);
  }
  /* The chevron points down when closed; turned a quarter it points to the inline end, and the other way in right-to-left text. */
  .disclosure {
    --glass-icon-stroke-width: var(--glass-font-headline-icon-stroke);
    color: var(--glass-color-label-tertiary);
    transform: rotate(-90deg);
  }
  :host(:dir(rtl)) .disclosure {
    transform: rotate(90deg);
  }
  .checkmark,
  .mark {
    color: var(--glass-color-accent);
  }
  .mark {
    opacity: 1;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  @starting-style {
    .mark {
      opacity: 0;
    }
  }
  .detail {
    display: inline-flex;
    padding: 0;
    border: 0;
    background: none;
    color: var(--glass-color-accent);
    font: inherit;
    cursor: default;
    appearance: none;
    -webkit-appearance: none;
  }
  .detail:disabled {
    cursor: not-allowed;
  }
  /* Press (S13): the row is lit while the pointer is down. */
  :host(:state(pressed)) .row {
    background-color: var(--glass-color-fill-tertiary);
  }
  :host(:state(disabled)) .row {
    opacity: var(--glass-opacity-disabled);
  }
  /* macOS selection: an accent fill with white text, grey while the list or the window is not active (the list sets the colours). */
  :host(:state(selected):state(platform-macos)) .row {
    border-radius: var(--glass-radius-control);
    background-color: var(--_glass-list-selection-bg, var(--glass-color-accent));
    color: var(--_glass-list-selection-text, var(--glass-color-selection-text));
  }
  :host(:state(selected):state(platform-macos)) :is(.subtitle, .trailing, .disclosure, .checkmark, .detail) {
    color: inherit;
  }
  /* The line is not drawn under the selection highlight (macOS), and not under the row above it. */
  :host(:state(selected):state(platform-macos)),
  :host(:state(separator-hidden)) {
    --_glass-row-sep-main: 0;
    --_glass-row-sep-row: 0;
  }
  /* Forced colours: the selection is the system highlight, on every platform. */
  @media (forced-colors: active) {
    :host(:state(selected)) .row,
    :host(:state(selected):state(platform-macos)) .row {
      forced-color-adjust: none;
      background-color: Highlight;
      color: HighlightText;
    }
    :host(:state(selected)) :is(.subtitle, .trailing, .disclosure, .checkmark, .mark, .detail) {
      color: inherit;
    }
  }
  /* The Apple focus ring (the \`focusRing\` setting), as in the shared ring: accent at 50 percent, outside and inside the row. */
  :host(:state(focus-ring-apple):focus-visible) {
    outline: none;
  }
  :host(:state(focus-ring-apple):focus-visible) .row,
  :host(:state(focus-ring-apple)) .action:focus-visible {
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple):focus-visible) .row,
    :host(:state(focus-ring-apple)) .action:focus-visible {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
  }
`;
