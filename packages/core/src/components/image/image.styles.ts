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
  /* The error look: the alt text, or an icon. Both fill the box and are clipped to it. */
  .fallback {
    overflow: hidden;
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    font-weight: var(--glass-font-footnote-weight);
    letter-spacing: var(--glass-font-footnote-tracking);
  }
  .fallback-text,
  .fallback-icon {
    position: absolute;
    inset: 0;
    display: none;
    box-sizing: border-box;
    align-items: center;
    justify-content: center;
    padding: var(--glass-space-control-block-small);
    overflow: hidden;
    min-inline-size: 0;
    min-block-size: 0;
  }
  :host(:state(fallback-text)) .fallback-text,
  :host(:state(fallback-icon)) .fallback-icon {
    display: flex;
  }
  .fallback-text {
    /* Spec 5.5 says label-secondary, but that is 3.3:1 on the placeholder fill (axe color-contrast fails at 4.5:1). */
    color: var(--glass-color-label);
    text-align: center;
  }
  .fallback-copy {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--_glass-image-lines, 1);
    line-clamp: var(--_glass-image-lines, 1);
    max-inline-size: 100%;
    min-inline-size: 0;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .fallback-icon {
    color: var(--glass-color-label-tertiary);
  }
  .fallback-icon svg {
    display: block;
    inline-size: 50%;
    block-size: 50%;
    max-inline-size: var(--glass-size-avatar-small);
    max-block-size: var(--glass-size-avatar-small);
  }
  @media (forced-colors: active) {
    .fallback {
      background: Canvas;
      border: var(--glass-width-separator) solid CanvasText;
      color: CanvasText;
    }
    .fallback-text,
    .fallback-icon {
      color: CanvasText;
    }
  }
`;
