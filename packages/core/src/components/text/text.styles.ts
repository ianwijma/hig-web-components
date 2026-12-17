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
  @media (forced-colors: active) {
    .base {
      color: CanvasText;
    }
  }
`;
