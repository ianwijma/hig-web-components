import { css } from 'lit';
import { GlassDisclosureBase } from '../../bases/disclosure-base';

/**
 * Styles of `glass-disclosure-button` (S18, kit macOS "Disclosure Button": 24x24, radius 6). The summary is the square
 * button; the revealed content sits below it. A pressed or hovered button changes its fill; the press also scales the
 * square (the `press` motion key, the same scale as the other buttons). Increase Contrast adds a border. Not glass.
 */
export const disclosureButtonStyles = [
  GlassDisclosureBase.styles,
  css`
    [part='summary'] {
      display: inline-flex;
      justify-content: center;
      box-sizing: border-box;
      inline-size: var(--glass-size-disclosure-button);
      block-size: var(--glass-size-disclosure-button);
      border-radius: var(--glass-radius-disclosure-button);
      background: var(--glass-color-fill-tertiary);
      color: var(--glass-color-label-secondary);
      outline-offset: 0;
    }
    /* A larger target on touch, centred on both axes; the look keeps its size (the same box as the buttons). */
    @media (pointer: coarse) {
      [part='summary'] {
        position: relative;
      }
      [part='summary']::before {
        content: '';
        position: absolute;
        /* glass-allow-value: min(0px, ...) caps the growth at 0; the same expression as the button base */
        inset-inline: min(0px, calc((100% - var(--glass-size-hit-target)) / 2));
        /* glass-allow-value: same */
        inset-block: min(0px, calc((100% - var(--glass-size-hit-target)) / 2));
      }
    }
    /* Hover only where the device hovers; the press fill below wins. */
    @media (hover: hover) {
      [part='summary']:hover {
        background: var(--glass-color-fill-secondary);
      }
    }
    :host(:state(pressed)) [part='summary'] {
      background: var(--glass-color-fill);
    }
    glass-disclosure-chevron {
      flex: none;
    }
    [part='content'] {
      color: var(--glass-color-label);
    }
    /* The gap sits on the inner wrapper, not on the animated box: the box is truly 0 high when closed. */
    .inner {
      padding-block-start: var(--glass-space-disclosure-content-gap);
    }
    /* Increase Contrast: a border around the button, in the secondary label colour. */
    :host(:state(more-contrast)) [part='summary'] {
      border: var(--glass-width-stroke) solid var(--glass-color-label-secondary);
    }
    @media (forced-colors: active) {
      [part='summary'] {
        border: var(--glass-width-stroke) solid ButtonText;
        color: ButtonText;
      }
    }
  `,
];
