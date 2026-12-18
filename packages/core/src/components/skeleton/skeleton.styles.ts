import { css } from 'lit';

/**
 * Styles of `glass-skeleton` (extra component, S41-d). Every shape is a rounded block in the Apple quaternary system fill
 * (S41-r). The text bar height and radius scale with `--glass-text-scale` (the tokens do that); `rect` and `circle` do not.
 * Forced colours: the shapes get a `CanvasText` outline, because a translucent fill is not visible there.
 */
export const skeletonStyles = css`
  :host {
    --_glass-skeleton-fill: var(--glass-color-fill-quaternary);
    --_glass-skeleton-line-gap: calc(var(--glass-size-skeleton-text-height) / 2);
    display: block;
    box-sizing: border-box;
    min-inline-size: 0;
  }
  :host([hidden]) {
    display: none;
  }
  /* Increase Contrast: a stronger fill. */
  :host(:state(more-contrast)) {
    --_glass-skeleton-fill: var(--glass-color-fill-tertiary);
  }
  /* A circle is as wide as its token while the placeholder shows; the app sets a width on the host to change it. The height
     follows. Once the content has loaded the host is a plain block again, so the content keeps its own width. */
  :host(:state(shape-circle):state(placeholder)) {
    display: inline-block;
    inline-size: var(--glass-size-skeleton-circle);
    vertical-align: middle;
  }
  /* A rect fills the host. It needs a height of its own while the host has none (the content is hidden). The flex
     columns pass the host height (or its minimum) down to the shape. */
  :host(:state(shape-rect):state(placeholder)) {
    display: flex;
    flex-direction: column;
    min-block-size: var(--glass-size-skeleton-circle);
  }
  :host(:state(shape-rect):state(placeholder)) .base,
  :host(:state(shape-rect):state(placeholder)) .placeholder {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
  }
  :host(:state(shape-rect):state(placeholder)) .shape {
    flex: 1 1 auto;
    block-size: auto;
  }
  .base {
    display: block;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
  }
  .placeholder {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
  .placeholder[hidden],
  .content[hidden] {
    display: none;
  }
  .content {
    display: block;
  }
  .bars {
    display: flex;
    flex-direction: column;
    gap: var(--_glass-skeleton-line-gap);
  }
  .bar,
  .shape {
    display: block;
    box-sizing: border-box;
    background: var(--_glass-skeleton-fill);
  }
  .bar {
    block-size: var(--glass-size-skeleton-text-height);
    border-radius: var(--glass-size-skeleton-text-radius);
    inline-size: 100%;
  }
  /* The last of several lines is shorter (S41-q). */
  .bar.last {
    inline-size: 60%;
  }
  .shape {
    inline-size: 100%;
    block-size: 100%;
    border-radius: var(--glass-size-skeleton-text-radius);
  }
  .shape.circle {
    block-size: auto;
    aspect-ratio: 1;
    border-radius: 50%;
  }
  @media (forced-colors: active) {
    .bar,
    .shape {
      forced-color-adjust: none;
      background: transparent;
      outline: var(--glass-width-stroke) solid CanvasText;
      outline-offset: calc(var(--glass-width-stroke) * -1);
    }
  }
`;
