import { css } from 'lit';
import { focusRingStyles } from '../../interaction/focus-ring';

/**
 * Styles of `glass-link` (S06, by rule P19: Apple's `Link`). The text is the accent text colour (4.5:1), the font is
 * inherited, there is no visited colour. Pressing dims the label with the pressed opacity token. The underline follows
 * the `underline` attribute through the custom states `underline-hover` and `underline-always` (`auto` resolves to
 * `always` in running text).
 */
export const linkStyles = [
  focusRingStyles,
  css`
    :host {
      display: inline;
      -webkit-tap-highlight-color: transparent;
    }
    :host([hidden]) {
      display: none;
    }
    [part='base'] {
      color: var(--glass-color-accent-text);
      font: inherit;
      letter-spacing: inherit;
      text-decoration: none;
      touch-action: manipulation;
      transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    }
    /* A link without href is plain text, like a native a: no pointer, not focusable. */
    [part='base'][href] {
      cursor: pointer;
    }
    /* No visited colour (the same colour as an unvisited link). */
    [part='base']:visited {
      color: var(--glass-color-accent-text);
    }
    /* Press: the label dims while pressed. */
    :host(:state(pressed)) [part='base'] {
      opacity: var(--glass-opacity-pressed);
    }
    /* Reduce Motion: no fade, the dim is at once. */
    :host(:state(motion-reduced)) [part='base'],
    :host(:state(motion-none)) [part='base'] {
      transition: none;
    }

    /* The underline: auto (running text is always, standalone is none), none, hover, always. Increase Contrast always underlines. */
    :host(:state(underline-hover):state(hover)) [part='base'],
    :host(:state(underline-always)) [part='base'],
    :host(:state(more-contrast)) [part='base'] {
      text-decoration: underline;
    }

    /* Forced colours: the system link colour. */
    @media (forced-colors: active) {
      [part='base'],
      [part='base']:visited {
        forced-color-adjust: none;
        color: LinkText;
      }
    }
  `,
];
