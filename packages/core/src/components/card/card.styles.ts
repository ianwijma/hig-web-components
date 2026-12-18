import { css } from 'lit';
import { focusRingStyles } from '../../interaction/focus-ring';

/**
 * Styles of `glass-card` (S18). A rounded container in the grouped secondary background with the content padding.
 * With `href` the base is an `<a>` that looks the same, shows a pointer, fills darker on hover and scales while pressed
 * (the press animation is run on the base by the press controller; no dim, so the contrast holds). Only logical properties and tokens are used.
 */
export const cardStyles = [
  focusRingStyles,
  css`
    :host {
      --_glass-card-background: var(--glass-card-background, var(--glass-color-background-grouped-secondary));
      --_glass-card-radius: var(--glass-card-radius, var(--glass-radius-card));
      --_glass-card-padding: var(--glass-card-padding, var(--glass-space-content));
      display: block;
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }
    :host([hidden]) {
      display: none;
    }
    [part='base'] {
      display: block;
      box-sizing: border-box;
      margin: 0;
      padding: var(--_glass-card-padding);
      border-radius: var(--_glass-card-radius);
      background: var(--_glass-card-background);
      color: var(--glass-color-label);
      font: inherit;
      letter-spacing: inherit;
      text-decoration: none;
      transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    }
    /* A card link (PROVISIONAL, S18-o): pointer, touch. */    a[part='base'] {
      cursor: pointer;
      touch-action: manipulation;
    }
    a[part='base']:visited {
      color: var(--glass-color-label);
    }
    :host(:state(hover)) a[part='base'] {
      background: var(--glass-color-background-grouped-tertiary);
    }
    /* Reduce Motion: no fade of the hover fill. */
    :host(:state(motion-reduced)) [part='base'],
    :host(:state(motion-none)) [part='base'] {
      transition: none;
    }

    /* Reduce Transparency and Increase Contrast: the card keeps its opaque fill; Increase Contrast adds an outline. */
    :host(:state(more-contrast)) [part='base'] {
      outline: var(--glass-width-separator) solid var(--glass-color-label-tertiary);
      outline-offset: calc(-1 * var(--glass-width-separator));
    }
    /* The focus ring of a card link follows the card shape. */
    a[part='base']:focus-visible {
      border-radius: var(--_glass-card-radius);
    }

    @media (forced-colors: active) {
      [part='base'] {
        forced-color-adjust: none;
        background: Canvas;
        color: CanvasText;
        outline: var(--glass-width-separator) solid CanvasText;
        outline-offset: calc(-1 * var(--glass-width-separator));
      }
      a[part='base'],
      a[part='base']:visited {
        color: LinkText;
      }
    }
  `,
];
