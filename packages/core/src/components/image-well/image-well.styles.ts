import { css } from 'lit';

/** Styles of `glass-image-well`. The drop highlight follows the motion channel `--glass-image-well-target` on the base. */
export const imageWellStyles = css`
  :host {
    --_strong: calc(var(--glass-width-stroke) * 4);
    display: inline-block;
    vertical-align: middle;
    inline-size: var(--glass-size-image-well);
    block-size: var(--glass-size-image-well);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  .base {
    position: relative;
    display: block;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    padding: var(--glass-space-image-well-pad);
    border-radius: var(--glass-radius-small);
    background: var(--glass-color-fill-tertiary);
    box-shadow: inset 0 0 0 var(--glass-width-separator) var(--glass-color-separator);
  }
  :host(:state(disabled)) .base {
    opacity: var(--glass-opacity-disabled);
  }
  .image {
    --glass-image-placeholder: transparent;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    border-radius: calc(var(--glass-radius-small) - var(--glass-space-image-well-pad));
    overflow: hidden;
  }
  .placeholder {
    display: grid;
    place-items: center;
    inline-size: 100%;
    block-size: 100%;
    color: var(--glass-color-label-secondary);
  }

  /* Shows while a file is dragged over the well: an accent frame and wash. */
  .highlight {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: color-mix(in srgb, var(--glass-color-accent) 20%, transparent);
    box-shadow: inset 0 0 0 calc(var(--glass-width-separator) * 3) var(--glass-color-accent);
    opacity: var(--glass-image-well-target, 0);
    pointer-events: none;
  }

  /* The native input: over the whole box, with nothing of its own to see. */
  .control {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: inherit;
    background: transparent;
    /* No room for the "no file chosen" text. Not a transparent colour: the focus ring takes the text colour. */
    font-size: 0;
    cursor: pointer;
  }
  :host(:state(disabled)) .control {
    cursor: default;
  }
  .control::file-selector-button {
    display: none;
  }

  .clear {
    position: absolute;
    inset-block-start: calc(var(--glass-size-image-well-clear) / -4);
    inset-inline-end: calc(var(--glass-size-image-well-clear) / -4);
    display: grid;
    place-items: center;
    box-sizing: border-box;
    inline-size: var(--glass-size-image-well-clear);
    block-size: var(--glass-size-image-well-clear);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-label);
    color: var(--glass-color-background);
    cursor: pointer;
  }
  /* The hit area grows outward from the corner, so most of the well still opens the file dialog. */
  .clear::before {
    content: '';
    position: absolute;
    inset-block-end: 0;
    inset-inline-start: 0;
    inline-size: max(100%, var(--glass-size-hit-target-min));
    block-size: max(100%, var(--glass-size-hit-target-min));
  }

  :host(:state(more-contrast)) .base {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label);
  }
  :host(:state(more-contrast)) .placeholder {
    color: var(--glass-color-label);
  }
  @media (forced-colors: active) {
    .base {
      border: var(--glass-width-separator) solid ButtonText;
    }
    :host(:state(disabled)) .base {
      border-color: GrayText;
    }
    .highlight {
      background: transparent;
      border: calc(var(--glass-width-separator) * 3) solid Highlight;
    }
    .clear {
      border: var(--glass-width-separator) solid ButtonText;
    }
  }
`;
