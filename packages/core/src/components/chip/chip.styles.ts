import { css } from 'lit';

/**
 * Styles of `glass-chip`. The look is custom properties on the host (`--_fill`, `--_color`), set from the custom
 * states `variant-glass` and `on`; one set of rules draws it. The layers inside the base: the glass surface (glass),
 * the fill (`.fill`), then icon and label. The remove button sits over the trailing edge of the base.
 */
export const chipStyles = css`
  :host {
    --_fill: var(--glass-color-fill-secondary);
    --_fill-hover: var(--glass-color-fill);
    --_fill-pressed: color-mix(in srgb, var(--glass-color-fill) 100%, var(--glass-color-label) 10%);
    --_color: var(--glass-color-label);
    position: relative;
  }

  /* flat, selected: the accent fill and a white label (S07-b). */
  :host(:state(on)) {
    --_fill: var(--glass-color-accent);
    --_fill-hover: color-mix(in srgb, var(--glass-color-accent) 88%, var(--glass-color-label));
    --_fill-pressed: color-mix(in srgb, var(--glass-color-accent) 76%, var(--glass-color-label));
    /* glass-allow-value: the label on an accent fill is white in both colour schemes (kit); there is no token for it */
    --_color: white;
  }

  /* glass: the label is the primary label colour; selected lays the accent over the glass so the rim still shows. */
  :host(:state(variant-glass)) {
    --_fill: transparent;
    --_fill-hover: var(--glass-color-fill-quaternary);
    --_fill-pressed: var(--glass-color-fill-tertiary);
  }
  :host(:state(variant-glass):state(on)) {
    --_fill: color-mix(in srgb, var(--glass-color-accent) 85%, transparent);
    --_fill-hover: color-mix(in srgb, var(--glass-color-accent) 92%, transparent);
    --_fill-pressed: var(--glass-color-accent);
  }
  /* glass at the clear level: the glass is dimmed (G8b-d), so the label uses the dark-scheme colours in both schemes. */
  :host(:state(variant-glass):state(glass-dimmed):not(:state(on))) {
    --glass-color-label: var(--glass-material-clear-label);
    --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
    --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
    --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
  }

  [part='base'] {
    gap: var(--glass-size-chip-gap);
    min-block-size: var(--glass-size-chip-height);
    padding-inline: var(--glass-size-chip-padding);
    border-radius: var(--glass-radius-capsule);
    color: var(--_color);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    font-weight: var(--glass-font-subheadline-weight);
    letter-spacing: var(--glass-font-subheadline-tracking);
    white-space: nowrap;
  }
  /* Not selectable: no control, so no pointer cursor and no button reset needed beyond the layout. */
  .plain {
    position: relative;
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-inline-size: 0;
  }
  /* Room for the remove button. */
  :host(:state(removable)) [part='base'] {
    padding-inline-end: calc(var(--glass-size-chip-padding) / 2 + var(--glass-size-chip-remove-size) + var(--glass-size-chip-gap));
  }
  [hidden] {
    display: none !important;
  }

  .surface,
  .fill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  .fill {
    box-sizing: border-box;
    background: var(--_fill);
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  :host(:state(selectable):state(hover)) .fill {
    background: var(--_fill-hover);
  }
  :host(:state(selectable):state(pressed)) .fill {
    background: var(--_fill-pressed);
  }
  .icon,
  .label {
    position: relative;
  }
  .icon {
    display: inline-flex;
    flex: none;
    align-items: center;
  }
  /* The icon is as large as the label text. */
  ::slotted([slot='icon']) {
    --glass-icon-text-size: var(--glass-font-subheadline-size);
  }
  .label {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* The remove button: a round target over the trailing edge, in the colour of the label. */
  .remove {
    position: absolute;
    inset-inline-end: calc(var(--glass-size-chip-padding) / 2);
    inset-block: 0;
    margin-block: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    inline-size: var(--glass-size-chip-remove-size);
    block-size: var(--glass-size-chip-remove-size);
    margin-inline: 0;
    padding: 0;
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: transparent;
    color: var(--_color);
    cursor: default;
    -webkit-appearance: none;
    appearance: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    opacity: 0.7;
  }
  .remove:hover {
    background: var(--glass-color-fill-tertiary);
    opacity: 1;
  }
  .remove:disabled {
    cursor: not-allowed;
  }
  .remove-icon {
    --glass-icon-size: calc(var(--glass-size-chip-remove-size) * 0.6);
    --glass-icon-stroke-width: 2;
  }
  /* A larger target on touch; the look keeps its size. */
  @media (pointer: coarse) {
    .remove::before {
      content: '';
      position: absolute;
      inset: auto;
      inset-inline-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      inset-block-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      inline-size: max(100%, var(--glass-size-hit-target));
      block-size: max(100%, var(--glass-size-hit-target));
    }
  }

  /* Disabled: the label is tertiary, the fill stays. A selected chip keeps its white label at half opacity. */
  :host(:state(disabled)) [part='base'],
  :host(:state(disabled)) .remove {
    color: var(--glass-color-label-tertiary);
  }
  :host(:state(disabled):state(on)) [part='base'],
  :host(:state(disabled):state(on)) .remove {
    color: var(--_color);
  }
  :host(:state(disabled):state(on)) :is(.icon, .label, .remove) {
    opacity: var(--glass-opacity-disabled);
  }

  /* Increase Contrast: a strong border and a bold label. The glass surface draws its own border. */
  :host(:state(more-contrast)) [part='base'] {
    /* glass-allow-value: Increase Contrast wants plain bold; no token has weight 700 for body text */
    font-weight: bold;
  }
  :host(:state(more-contrast)) .fill {
    border: var(--glass-width-stroke) solid var(--glass-color-label);
  }
  :host(:state(more-contrast)) .remove {
    opacity: 1;
  }

  /* Forced colours: system colours, a border always; selected uses the highlight pair. */
  @media (forced-colors: active) {
    [part='base'] {
      forced-color-adjust: none;
      color: ButtonText;
    }
    .fill {
      background: ButtonFace;
      border: var(--glass-width-stroke) solid ButtonText;
    }
    .remove {
      forced-color-adjust: none;
      color: ButtonText;
      opacity: 1;
    }
    :host(:state(on)) [part='base'],
    :host(:state(on)) .remove {
      color: HighlightText;
    }
    :host(:state(on)) .fill {
      background: Highlight;
      border-color: Highlight;
    }
    .remove:hover {
      background: transparent;
      outline: var(--glass-width-stroke) solid ButtonText;
    }
    :host(:state(disabled)) [part='base'],
    :host(:state(disabled)) .remove,
    :host(:state(disabled)) .fill {
      color: GrayText;
      border-color: GrayText;
    }
    :host(:state(disabled):state(on)) .fill {
      background: ButtonFace;
    }
    .surface {
      display: none;
    }
  }
`;
