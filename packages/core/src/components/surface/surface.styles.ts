import { css } from 'lit';
import { materialTokenStyles } from '../../tokens/material.generated';

export const surfaceStyles = [
  materialTokenStyles,
  css`
    :host {
      display: block;
      position: relative;
      border-radius: var(--_glass-surface-radius, var(--glass-radius-capsule));
      /* The press glow channel inherits (the layer reads the host's value). Reset it per surface, so a surface inside a pressed one does not glow. The motion controller sets it inline, which wins. */
      --glass-press-glow: 0;
    }
    /* The clear level lays a 35% dark dim over the backdrop (G8b-d), so content on it takes the dark-scheme text colours in both schemes. Slotted children inherit the tokens. Reduce Transparency and Increase Contrast draw no dim, so \`glass-dimmed\` is off there. */
    :host(:state(glass-dimmed)) {
      --glass-color-label: var(--glass-material-clear-label);
      --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
      --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
      --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
      --glass-color-red-text: var(--glass-material-clear-red-text);
      color: var(--glass-color-label);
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
