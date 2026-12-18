import { css } from 'lit';

/**
 * Styles of `glass-box` (S18, by rule P19: SwiftUI `GroupBox`). The `<fieldset>` is reset (no border, no padding, no
 * minimum width). iOS: the fieldset is the rounded grouped background and the title sits inside it, on top. macOS: the
 * title sits above the box and the background is the content area. Only logical properties and tokens are used, so
 * right-to-left text needs no code.
 */
export const boxStyles = css`
  :host {
    --_glass-box-background: var(--glass-box-background, var(--glass-color-background-grouped-secondary));
    --_glass-box-radius: var(--glass-box-radius, var(--glass-radius-box));
    --_glass-box-padding: var(--glass-box-padding, var(--glass-space-box-padding));
    display: block;
    box-sizing: border-box;
    color: var(--glass-color-label);
  }
  :host([hidden]) {
    display: none;
  }
  [part='base'] {
    display: block;
    box-sizing: border-box;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
    color: inherit;
    font: inherit;
  }
  /* The title: a legend taken out of the border line (there is none), plain block flow. */
  [part='title'] {
    display: block;
    box-sizing: border-box;
    padding: 0;
    margin-block-end: var(--glass-space-box-title-gap);
    color: var(--glass-color-label);
    font-size: var(--glass-font-headline-size);
    line-height: var(--glass-font-headline-line-height);
    font-weight: var(--glass-font-headline-weight);
    letter-spacing: var(--glass-font-headline-tracking);
  }
  [part='content'] {
    display: block;
    box-sizing: border-box;
    min-inline-size: 0;
  }

  /* iOS (default): the fieldset is the box, the title is inside it. */
  :host(:state(platform-ios)) [part='base'] {
    padding: var(--_glass-box-padding);
    border-radius: var(--_glass-box-radius);
    background: var(--_glass-box-background);
  }
  /* macOS: the title is above the box, the content area is the box. */
  :host(:state(platform-macos)) [part='content'] {
    padding: var(--_glass-box-padding);
    border-radius: var(--_glass-box-radius);
    background: var(--_glass-box-background);
  }
  :host(:state(platform-macos)) {
    --_glass-box-background: var(--glass-box-background, var(--glass-color-fill-quaternary));
  }

  /* Reduce Transparency: no translucent fill, the opaque grouped colour (macOS; iOS already uses it). */
  :host(:state(reduced-transparency):state(platform-macos)) {
    --_glass-box-background: var(--glass-box-background, var(--glass-color-background-grouped-secondary));
  }
  /* Increase Contrast: a line around the box, so its edge does not rest on a faint fill. */
  :host(:state(more-contrast):state(platform-ios)) [part='base'],
  :host(:state(more-contrast):state(platform-macos)) [part='content'] {
    outline: var(--glass-width-separator) solid var(--glass-color-label-tertiary);
    outline-offset: calc(-1 * var(--glass-width-separator));
  }

  /* Forced colours: the system colours, with a border so the box is still seen. */
  @media (forced-colors: active) {
    :host(:state(platform-ios)) [part='base'],
    :host(:state(platform-macos)) [part='content'] {
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      outline: var(--glass-width-separator) solid CanvasText;
      outline-offset: calc(-1 * var(--glass-width-separator));
    }
  }
`;
