import { css } from 'lit';

/**
 * Styles of `glass-text`. Size, line height, weight and tracking come from the text style tokens, which switch
 * with the platform and follow `textSizing` and `textScale`. The colour is inherited unless `color` or
 * `--glass-text-color` says otherwise.
 *
 * One `:host([text-style=...])` block per style points the private properties at its `--glass-font-<style>-*`
 * tokens. `body` is the default on `:host` itself. A style without an emphasized token (iOS headline) keeps its weight.
 */
export const textStyles = css`
  :host {
    --_glass-text-size: var(--glass-font-body-size);
    --_glass-text-line-height: var(--glass-font-body-line-height);
    --_glass-text-weight: var(--glass-font-body-weight);
    --_glass-text-weight-emphasized: var(--glass-font-body-weight-emphasized, var(--glass-font-body-weight));
    --_glass-text-tracking: var(--glass-font-body-tracking);
    /* Guaranteed-invalid by default, so the colour declaration below falls back to inheriting. */
    --_glass-text-color: initial;
    display: inline;
  }
  :host([hidden]) {
    display: none;
  }
  :host([text-style='large-title']) {
    --_glass-text-size: var(--glass-font-large-title-size);
    --_glass-text-line-height: var(--glass-font-large-title-line-height);
    --_glass-text-weight: var(--glass-font-large-title-weight);
    --_glass-text-weight-emphasized: var(--glass-font-large-title-weight-emphasized, var(--glass-font-large-title-weight));
    --_glass-text-tracking: var(--glass-font-large-title-tracking);
  }
  :host([text-style='title-1']) {
    --_glass-text-size: var(--glass-font-title-1-size);
    --_glass-text-line-height: var(--glass-font-title-1-line-height);
    --_glass-text-weight: var(--glass-font-title-1-weight);
    --_glass-text-weight-emphasized: var(--glass-font-title-1-weight-emphasized, var(--glass-font-title-1-weight));
    --_glass-text-tracking: var(--glass-font-title-1-tracking);
  }
  :host([text-style='title-2']) {
    --_glass-text-size: var(--glass-font-title-2-size);
    --_glass-text-line-height: var(--glass-font-title-2-line-height);
    --_glass-text-weight: var(--glass-font-title-2-weight);
    --_glass-text-weight-emphasized: var(--glass-font-title-2-weight-emphasized, var(--glass-font-title-2-weight));
    --_glass-text-tracking: var(--glass-font-title-2-tracking);
  }
  :host([text-style='title-3']) {
    --_glass-text-size: var(--glass-font-title-3-size);
    --_glass-text-line-height: var(--glass-font-title-3-line-height);
    --_glass-text-weight: var(--glass-font-title-3-weight);
    --_glass-text-weight-emphasized: var(--glass-font-title-3-weight-emphasized, var(--glass-font-title-3-weight));
    --_glass-text-tracking: var(--glass-font-title-3-tracking);
  }
  :host([text-style='headline']) {
    --_glass-text-size: var(--glass-font-headline-size);
    --_glass-text-line-height: var(--glass-font-headline-line-height);
    --_glass-text-weight: var(--glass-font-headline-weight);
    --_glass-text-weight-emphasized: var(--glass-font-headline-weight-emphasized, var(--glass-font-headline-weight));
    --_glass-text-tracking: var(--glass-font-headline-tracking);
  }
  :host([text-style='callout']) {
    --_glass-text-size: var(--glass-font-callout-size);
    --_glass-text-line-height: var(--glass-font-callout-line-height);
    --_glass-text-weight: var(--glass-font-callout-weight);
    --_glass-text-weight-emphasized: var(--glass-font-callout-weight-emphasized, var(--glass-font-callout-weight));
    --_glass-text-tracking: var(--glass-font-callout-tracking);
  }
  :host([text-style='subheadline']) {
    --_glass-text-size: var(--glass-font-subheadline-size);
    --_glass-text-line-height: var(--glass-font-subheadline-line-height);
    --_glass-text-weight: var(--glass-font-subheadline-weight);
    --_glass-text-weight-emphasized: var(--glass-font-subheadline-weight-emphasized, var(--glass-font-subheadline-weight));
    --_glass-text-tracking: var(--glass-font-subheadline-tracking);
  }
  :host([text-style='footnote']) {
    --_glass-text-size: var(--glass-font-footnote-size);
    --_glass-text-line-height: var(--glass-font-footnote-line-height);
    --_glass-text-weight: var(--glass-font-footnote-weight);
    --_glass-text-weight-emphasized: var(--glass-font-footnote-weight-emphasized, var(--glass-font-footnote-weight));
    --_glass-text-tracking: var(--glass-font-footnote-tracking);
  }
  :host([text-style='caption-1']) {
    --_glass-text-size: var(--glass-font-caption-1-size);
    --_glass-text-line-height: var(--glass-font-caption-1-line-height);
    --_glass-text-weight: var(--glass-font-caption-1-weight);
    --_glass-text-weight-emphasized: var(--glass-font-caption-1-weight-emphasized, var(--glass-font-caption-1-weight));
    --_glass-text-tracking: var(--glass-font-caption-1-tracking);
  }
  :host([text-style='caption-2']) {
    --_glass-text-size: var(--glass-font-caption-2-size);
    --_glass-text-line-height: var(--glass-font-caption-2-line-height);
    --_glass-text-weight: var(--glass-font-caption-2-weight);
    --_glass-text-weight-emphasized: var(--glass-font-caption-2-weight-emphasized, var(--glass-font-caption-2-weight));
    --_glass-text-tracking: var(--glass-font-caption-2-tracking);
  }
  :host([color='primary']) {
    --_glass-text-color: var(--glass-color-label);
  }
  :host([color='secondary']) {
    --_glass-text-color: var(--glass-color-label-secondary);
  }
  :host([color='tertiary']) {
    --_glass-text-color: var(--glass-color-label-tertiary);
  }
  :host([color='quaternary']) {
    --_glass-text-color: var(--glass-color-label-quaternary);
  }
  :host(:state(line-limited)) {
    display: block;
  }
  .base {
    /* An undefined --_glass-text-color makes this declaration invalid at computed time: the colour is inherited. */
    color: var(--glass-text-color, var(--_glass-text-color));
    font-size: var(--_glass-text-size);
    line-height: var(--_glass-text-line-height);
    font-weight: var(--_glass-text-weight);
    letter-spacing: var(--_glass-text-tracking);
  }
  :host([emphasized]) .base {
    font-weight: var(--_glass-text-weight-emphasized);
  }
  /* Increase Contrast: the emphasized weight, like the bold text on surfaces. */
  :host(:state(more-contrast)) .base {
    font-weight: var(--_glass-text-weight-emphasized);
  }
  :host([monospaced]) .base {
    font-family: var(--glass-font-mono);
  }
  :host([numeric]) .base {
    font-variant-numeric: tabular-nums;
  }
  /* Selection off: inherited by the slotted text and markup (the flat tree runs through the slot). Safari needs the prefix. */
  :host([unselectable]) .base {
    user-select: none;
    -webkit-user-select: none;
  }
  /* The slot wrapper adds no box. */
  .text {
    display: contents;
  }
  .overlay {
    display: none;
    user-select: none;
    -webkit-user-select: none;
    white-space: pre;
    /*
     * The columns are drawn in the order they are written. The cells are objects without a direction, so the bidi
     * algorithm would otherwise place them by their neighbours (and flip them in right to left text or between Arabic-Indic
     * digits). The element only rolls text that rests in this order too (see #readsInOrder).
     */
    direction: ltr;
    unicode-bidi: bidi-override;
    --_glass-text-travel: 1;
    --_glass-text-direction: 1;
  }
  .overlay.down {
    --_glass-text-direction: -1;
  }
  /* Numeric roll: the real text is only clipped away (it stays in the accessibility tree), the aria-hidden overlay shows. */
  :host(:state(animating)) .text {
    /* The wrapper needs a box here: clip and size have no effect on display: contents. */
    display: inline-block;
    position: absolute;
    inline-size: 0;
    block-size: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  :host(:state(animating)) .overlay {
    display: inline;
  }
  /* Reduce Motion: no movement, the old and the new character cross-fade in place. */
  /* The class latches the fade for the running roll: Reduce Motion switched off mid-roll takes effect on the next change. */
  :host(:state(motion-reduced)) .overlay,
  .overlay.reduced {
    --_glass-text-travel: 0;
  }
  .cell {
    display: inline-grid;
    overflow: clip;
  }
  .cell > * {
    grid-area: 1 / 1;
  }
  /* --glass-text-roll runs from 0 to 1 on the overlay (motion map key "state"). */
  .old {
    translate: 0 calc(var(--glass-text-roll) * var(--_glass-text-direction) * var(--_glass-text-travel) * -100%);
    opacity: calc(1 - var(--glass-text-roll));
  }
  .new {
    translate: 0 calc((1 - var(--glass-text-roll)) * var(--_glass-text-direction) * var(--_glass-text-travel) * 100%);
    opacity: var(--glass-text-roll);
  }
  /* One line: ellipsis. */
  :host(:state(line-limited)) .base {
    display: block;
    overflow: hidden;
  }
  :host(:state(line-limited)) .base.single {
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  /* More lines: line clamp. */
  :host(:state(line-limited)) .base.multi {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--_glass-text-lines);
    line-clamp: var(--_glass-text-lines);
  }
  /* Forced colours: a label colour step becomes CanvasText. Without one the colour stays inherited (LinkText in a link). */
  @media (forced-colors: active) {
    :host([color]) .base {
      color: CanvasText;
    }
  }
`;
