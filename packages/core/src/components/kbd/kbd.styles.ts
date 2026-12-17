import { css } from 'lit';

/**
 * Styles of `glass-kbd`. Plain: colour and font come from the context (a menu row sets the secondary label colour).
 * Keycap: one small box per key. The key run reads left to right and is isolated, also in RTL. The spoken text is
 * visually hidden, not removed, so a screen reader reads it once.
 *
 * One `:host([text-style=...])` block per text style points the private properties at the `--glass-font-<style>-*`
 * tokens, which switch with the platform. Without a `text-style` none is set and the font is inherited.
 */
export const kbdStyles = css`
  :host {
    display: inline;
  }
  :host([hidden]) {
    display: none;
  }
  :host([text-style='large-title']) {
    --_glass-kbd-size: var(--glass-font-large-title-size);
    --_glass-kbd-line-height: var(--glass-font-large-title-line-height);
    --_glass-kbd-weight: var(--glass-font-large-title-weight);
    --_glass-kbd-tracking: var(--glass-font-large-title-tracking);
  }
  :host([text-style='title-1']) {
    --_glass-kbd-size: var(--glass-font-title-1-size);
    --_glass-kbd-line-height: var(--glass-font-title-1-line-height);
    --_glass-kbd-weight: var(--glass-font-title-1-weight);
    --_glass-kbd-tracking: var(--glass-font-title-1-tracking);
  }
  :host([text-style='title-2']) {
    --_glass-kbd-size: var(--glass-font-title-2-size);
    --_glass-kbd-line-height: var(--glass-font-title-2-line-height);
    --_glass-kbd-weight: var(--glass-font-title-2-weight);
    --_glass-kbd-tracking: var(--glass-font-title-2-tracking);
  }
  :host([text-style='title-3']) {
    --_glass-kbd-size: var(--glass-font-title-3-size);
    --_glass-kbd-line-height: var(--glass-font-title-3-line-height);
    --_glass-kbd-weight: var(--glass-font-title-3-weight);
    --_glass-kbd-tracking: var(--glass-font-title-3-tracking);
  }
  :host([text-style='headline']) {
    --_glass-kbd-size: var(--glass-font-headline-size);
    --_glass-kbd-line-height: var(--glass-font-headline-line-height);
    --_glass-kbd-weight: var(--glass-font-headline-weight);
    --_glass-kbd-tracking: var(--glass-font-headline-tracking);
  }
  :host([text-style='body']) {
    --_glass-kbd-size: var(--glass-font-body-size);
    --_glass-kbd-line-height: var(--glass-font-body-line-height);
    --_glass-kbd-weight: var(--glass-font-body-weight);
    --_glass-kbd-tracking: var(--glass-font-body-tracking);
  }
  :host([text-style='callout']) {
    --_glass-kbd-size: var(--glass-font-callout-size);
    --_glass-kbd-line-height: var(--glass-font-callout-line-height);
    --_glass-kbd-weight: var(--glass-font-callout-weight);
    --_glass-kbd-tracking: var(--glass-font-callout-tracking);
  }
  :host([text-style='subheadline']) {
    --_glass-kbd-size: var(--glass-font-subheadline-size);
    --_glass-kbd-line-height: var(--glass-font-subheadline-line-height);
    --_glass-kbd-weight: var(--glass-font-subheadline-weight);
    --_glass-kbd-tracking: var(--glass-font-subheadline-tracking);
  }
  :host([text-style='footnote']) {
    --_glass-kbd-size: var(--glass-font-footnote-size);
    --_glass-kbd-line-height: var(--glass-font-footnote-line-height);
    --_glass-kbd-weight: var(--glass-font-footnote-weight);
    --_glass-kbd-tracking: var(--glass-font-footnote-tracking);
  }
  :host([text-style='caption-1']) {
    --_glass-kbd-size: var(--glass-font-caption-1-size);
    --_glass-kbd-line-height: var(--glass-font-caption-1-line-height);
    --_glass-kbd-weight: var(--glass-font-caption-1-weight);
    --_glass-kbd-tracking: var(--glass-font-caption-1-tracking);
  }
  :host([text-style='caption-2']) {
    --_glass-kbd-size: var(--glass-font-caption-2-size);
    --_glass-kbd-line-height: var(--glass-font-caption-2-line-height);
    --_glass-kbd-weight: var(--glass-font-caption-2-weight);
    --_glass-kbd-tracking: var(--glass-font-caption-2-tracking);
  }
  /* The user agent makes kbd monospaced and smaller: the font is the context's (or the text style's) instead. */
  .base,
  .key {
    font: inherit;
    letter-spacing: inherit;
  }
  :host([text-style]) .base {
    font-size: var(--_glass-kbd-size);
    line-height: var(--_glass-kbd-line-height);
    font-weight: var(--_glass-kbd-weight);
    letter-spacing: var(--_glass-kbd-tracking);
  }
  .base {
    display: inline;
    white-space: nowrap;
  }
  .run {
    display: inline;
    direction: ltr;
    unicode-bidi: isolate;
  }
  /* Visually hidden, still read by assistive technology. */
  .spoken {
    position: absolute;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    inline-size: 1px;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    block-size: 1px;
    /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
    margin: -1px;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  :host([variant='keycap']) .run {
    display: inline-flex;
    align-items: baseline;
    /* glass-allow-value: gap between caps, relative to the font size (spec 7.3) */
    gap: 0.2em;
  }
  :host([variant='keycap']) .key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    /* glass-allow-value: keycap minimum size relative to the font size (spec 7.3) */
    min-inline-size: 1.6em;
    /* glass-allow-value: keycap padding relative to the font size (spec 7.3) */
    padding-inline: 0.35em;
    /* Opaque, so the label contrast is the same on any surface (a translucent fill is not resolved by contrast checkers). */
    background: var(--glass-color-background-secondary);
    /* The label colour goes with the opaque cap, not with the context: white text on a filled button would be 1:1 on the cap. */
    color: var(--glass-color-label);
    border:var(--glass-width-separator) solid var(--glass-color-fill);
    border-radius: var(--glass-radius-keycap);
  }
  :host([variant='keycap']) .sep {
    /* glass-allow-value: space around the plus between caps, relative to the font size */
    margin-inline: 0.1em;
  }
  /* Increase Contrast: a stronger keycap border. */
  :host([variant='keycap']:state(more-contrast)) .key {
    border-color: var(--glass-color-label-tertiary);
  }
  /* Forced colours: the plain keys keep the colour they inherit (LinkText in a link, HighlightText on a selection). */
  @media (forced-colors: active) {
    :host([variant='keycap']) .key {
      color: CanvasText;
      background: Canvas;
      border-color: CanvasText;
    }
  }
`;
