import { css } from 'lit';

/**
 * Styles of `glass-app-icon` (S46). The side of the tile is a size token (`--glass-size-app-icon-*`, `--glass-app-icon-size`
 * wins), the corner radius is the side times `--glass-app-icon-radius-ratio`. The shown appearance is the custom state
 * `appearance-*` and `data-appearance` of the tile. Only logical properties and tokens are used.
 */
export const appIconStyles = css`
  :host {
    --_glass-app-icon-size: var(--glass-app-icon-size, var(--glass-size-app-icon-medium));
    display: inline-block;
    box-sizing: border-box;
    inline-size: var(--_glass-app-icon-size);
    color: var(--glass-color-label);
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
  :host([hidden]) {
    display: none;
  }
  :host([size='small']) {
    --_glass-app-icon-size: var(--glass-app-icon-size, var(--glass-size-app-icon-small));
  }
  :host([size='large']) {
    --_glass-app-icon-size: var(--glass-app-icon-size, var(--glass-size-app-icon-large));
  }
  /* An icon that is a trigger itself (own role or tab stop) has a touch target of at least the hit target, centred on it. An icon in a link or a
     button leaves that to the link or the button. */
  @media (pointer: coarse) {
    :host([role]) [part='base']::before,
    :host([tabindex]) [part='base']::before {
      content: '';
      position: absolute;
      /* glass-allow-value: the zero of min() has to be a length; the box grows to the hit target, never shrinks */
      inset-inline: min(0px, calc((100% - var(--glass-size-hit-target)) / 2));
      /* glass-allow-value: same zero as above */
      inset-block: min(0px, calc((100% - var(--glass-size-hit-target)) / 2));
    }
  }
  [part='base'] {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--glass-space-app-icon-label-gap);
    box-sizing: border-box;
    inline-size: 100%;
  }
  [part='tile'] {
    position: relative;
    flex: none;
    box-sizing: border-box;
    inline-size: var(--_glass-app-icon-size);
    block-size: var(--_glass-app-icon-size);
    border-radius: calc(var(--_glass-app-icon-size) * var(--glass-app-icon-radius-ratio));
    overflow: hidden;
    isolation: isolate;
  }
  /* The squircle corner where the browser has it; the rounded corner above is the fallback. */
  @supports (corner-shape: squircle) {
    [part='tile'] {
      corner-shape: squircle;
    }
  }
  [part='surface'] {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  [part='image'] {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
    border-radius: inherit;
    /* The image is a picture, not something to drag. */
    -webkit-user-drag: none;
  }
  [part='tint'] {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--glass-color-accent);
    mix-blend-mode: multiply;
    pointer-events: none;
  }

  /* Dark: the dark image on a dark tile. The tile switches the colour scheme, so the background token is its dark value. */
  [part='tile'][data-appearance='dark'],
  [part='tile'][data-appearance='tinted'] {
    color-scheme: dark;
    background: var(--glass-color-background);
  }
  /* Clear and tinted: the grayscale layer. Without a \`tinted-src\` the image is desaturated. */
  [part='tile'][data-desaturate] [part='image'] {
    filter: grayscale(1);
  }
  /* Clear: the layer glows on the clear glass. */
  [part='tile'][data-appearance='clear'] [part='image'] {
    mix-blend-mode: plus-lighter;
  }

  [part='label'] {
    display: block;
    box-sizing: border-box;
    max-inline-size: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: center;
    color: var(--glass-color-label);
    font-size: var(--glass-font-caption-1-size);
    line-height: var(--glass-font-caption-1-line-height);
    font-weight: var(--glass-font-caption-1-weight);
    letter-spacing: var(--glass-font-caption-1-tracking);
  }

  /* Forced colours: no glass, no tint, no blend; the image on a plain tile. */
  @media (forced-colors: active) {
    [part='surface'],
    [part='tint'] {
      display: none;
    }
    [part='tile'] {
      forced-color-adjust: none;
      border: var(--glass-width-separator) solid CanvasText;
      background: Canvas;
    }
    [part='tile'] [part='image'] {
      mix-blend-mode: normal;
      filter: none;
    }
    /* The glass and the tint are gone, so the looks differ by the edge of the tile. */
    [part='tile'][data-appearance='dark'] {
      border-width: calc(2 * var(--glass-width-separator));
    }
    [part='tile'][data-appearance='clear'] {
      border-style: dashed;
    }
    [part='tile'][data-appearance='tinted'] {
      border-style: dotted;
      border-width: calc(2 * var(--glass-width-separator));
    }
    [part='label'] {
      color: CanvasText;
    }
  }
`;
