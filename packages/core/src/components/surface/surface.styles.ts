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
  `,
];
