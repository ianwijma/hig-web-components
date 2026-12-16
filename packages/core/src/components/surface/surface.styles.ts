import { css } from 'lit';
import { materialTokenStyles } from '../../tokens/material.generated';

export const surfaceStyles = [
  materialTokenStyles,
  css`
    :host {
      display: block;
      position: relative;
      border-radius: var(--_glass-surface-radius, var(--glass-radius-capsule));
    }
    .layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
      border-radius: inherit;
    }
    .content {
      position: relative;
      border-radius: inherit;
    }
    :host(:state(more-contrast)) .content {
      /* glass-allow-value: Increase Contrast wants plain bold; no token has weight 700 for body text */
      font-weight: bold;
      color: var(--glass-color-label);
    }
  `,
];
