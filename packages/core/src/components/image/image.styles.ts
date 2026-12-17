import { css } from 'lit';

/**
 * Styles of `glass-image`. The host clips the image to its corner radius. The inner `<img>` fills the host
 * and fits its picture with `object-fit` and `object-position` (set from the `fit` and `position` attributes).
 */
export const imageStyles = css`
  :host {
    display: inline-block;
    overflow: hidden;
    border-radius: var(--_glass-image-radius, 0);
    aspect-ratio: var(--_glass-image-aspect, auto);
  }
  :host([hidden]) {
    display: none;
  }
  .base {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    /* The placeholder sits behind the image (z-index -1) without leaving the part. */
    isolation: isolate;
  }
  .image {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: var(--_glass-image-fit, fill);
    object-position: var(--_glass-image-position, center);
  }
  /* A second image only while a new \`src\` loads over the old one. */
  .image.incoming {
    position: absolute;
    inset: 0;
  }
  /* The fallback part: the placeholder fill while loading, and the error look. */
  .fallback {
    position: absolute;
    inset: 0;
    z-index: -1;
    display: none;
    box-sizing: border-box;
    pointer-events: none;
    background: var(--glass-image-placeholder, var(--glass-color-fill-tertiary));
  }
  :host(:state(loading)) .fallback,
  :host(:state(error)) .fallback,
  .base.fading .fallback {
    display: block;
  }
  /* FALLBACK LOOK (open question Q2): the error look is only the neutral fill above for now. Add the chosen look (icon, text) here and in renderFallback(). */
  @media (forced-colors: active) {
    .fallback {
      background: Canvas;
      border: var(--glass-width-separator) solid CanvasText;
      color: CanvasText;
    }
  }
`;
