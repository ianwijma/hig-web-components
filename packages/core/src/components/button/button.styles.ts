import { css } from 'lit';

/**
 * Styles of `glass-button`. The looks are custom properties on the host (`--_role`, `--_fill`, `--_color`),
 * set from the custom states `variant-*` and `role-destructive`; one set of rules draws them.
 * The layers inside the inner button: the glass surface (glass looks), the fill (`.fill`), then icon, spinner and label.
 */
export const buttonStyles = css`
  :host {
    --_role: var(--glass-color-accent);
    --_radius: var(--glass-radius-control);
    --_fill: transparent;
    --_fill-hover: var(--glass-color-fill-quaternary);
    --_fill-pressed: var(--glass-color-fill-tertiary);
    /* Coloured label text (G24b-s): the text shade of the role, readable on its own background. */
    --_text: var(--glass-color-accent-text);
    --_color: var(--_text);
  }
  :host(:state(role-destructive)) {
    --_role: var(--glass-color-red);
    --_text: var(--glass-color-red-text);
  }
  /* macOS: small and medium are rounded rectangles, large is a capsule (G24b-g). */
  :host(:state(platform-macos):state(control-size-large)) {
    --_radius: var(--glass-radius-capsule);
  }

  /* bordered: the kit fill, iOS #767680 at 0.12, macOS #000 at 0.08. */
  :host(:state(variant-bordered)) {
    --_fill: var(--glass-color-fill-tertiary);
    --_fill-hover: var(--glass-color-fill-secondary);
    --_fill-pressed: var(--glass-color-fill);
  }
  :host(:state(variant-bordered):state(platform-macos)) {
    --_fill: var(--glass-color-fill-quaternary);
    --_fill-hover: var(--glass-color-fill-tertiary);
    --_fill-pressed: var(--glass-color-fill-secondary);
  }
  /* bordered-tinted: the role colour at 20%. */
  :host(:state(variant-bordered-tinted)) {
    --_fill: color-mix(in srgb, var(--_role) 20%, transparent);
    --_fill-hover: color-mix(in srgb, var(--_role) 28%, transparent);
    --_fill-pressed: color-mix(in srgb, var(--_role) 36%, transparent);
  }
  /* The tint grows on hover and press, so the label moves toward the label colour to stay at 4.5:1 (G24b-s). */
  :host(:state(variant-bordered-tinted):state(hover)) {
    --_color: color-mix(in srgb, var(--_text) 88%, var(--glass-color-label));
  }
  :host(:state(variant-bordered-tinted):state(pressed)) {
    --_color: color-mix(in srgb, var(--_text) 78%, var(--glass-color-label));
  }
  /* bordered-prominent and primary: filled with the role colour, a white label (kit). */
  :host(:state(variant-bordered-prominent)) {
    --_fill: var(--_role);
    --_fill-hover: color-mix(in srgb, var(--_role) 88%, var(--glass-color-label));
    --_fill-pressed: color-mix(in srgb, var(--_role) 76%, var(--glass-color-label));
    /* glass-allow-value: the label on an accent or red fill is white in both colour schemes (kit); there is no token for it */
    --_color: white;
  }
  /* glass: the label is the primary label colour, the red text shade for destructive. */
  :host(:state(variant-glass)) {
    --_color: var(--glass-color-label);
  }
  :host(:state(variant-glass):state(role-destructive)) {
    --_color: var(--_text);
  }
  /* glass at the clear level: the glass is dimmed (G8b-d), so the label and the red text use the dark-scheme colours in both schemes. */
  :host(:state(variant-glass):state(glass-level-clear)) {
    --glass-color-label: var(--glass-material-clear-label);
    --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
    --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
    --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
    --glass-color-red-text: var(--glass-material-clear-red-text);
  }
  /* glass-prominent: the role colour over the glass, so the rim of the glass still shows. */
  :host(:state(variant-glass-prominent)) {
    --_fill: color-mix(in srgb, var(--_role) 85%, transparent);
    --_fill-hover: color-mix(in srgb, var(--_role) 92%, transparent);
    --_fill-pressed: var(--_role);
    /* glass-allow-value: the label on an accent or red fill is white in both colour schemes (kit); there is no token for it */
    --_color: white;
  }

  [part='base'] {
    gap: var(--glass-space-button-gap);
    min-block-size: var(--glass-size-control-height);
    padding-inline: var(--glass-space-button-inline);
    border-radius: var(--_radius);
    color: var(--_color);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-button-label-size);
    line-height: var(--glass-font-button-label-line-height);
    font-weight: var(--glass-font-button-label-weight);
    letter-spacing: var(--glass-font-button-label-tracking);
    white-space: nowrap;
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
  :host(:state(hover)) .fill {
    background: var(--_fill-hover);
  }
  :host(:state(pressed)) .fill {
    background: var(--_fill-pressed);
  }
  .icon,
  .spinner,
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
    --glass-icon-text-size: var(--glass-font-button-label-size);
  }
  /* The icon and the spinner follow the label colour (currentColor). */
  .spinner {
    flex: none;
    color: inherit;
    --glass-size-spinner: var(--glass-font-button-label-size);
  }
  .label {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Disabled: the label is tertiary, the fill stays. A prominent fill keeps its white label at half opacity. */
  :host(:state(disabled)) [part='base'] {
    color: var(--glass-color-label-tertiary);
  }
  :host(:state(disabled):state(variant-bordered-prominent)) [part='base'],
  :host(:state(disabled):state(variant-glass-prominent)) [part='base'] {
    color: var(--_color);
  }
  :host(:state(disabled):state(variant-bordered-prominent)) :is(.icon, .label),
  :host(:state(disabled):state(variant-glass-prominent)) :is(.icon, .label) {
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
  :host(:state(more-contrast):state(variant-borderless)) .fill {
    border-color: transparent;
  }

  /* Forced colours: system colours, a border on every look but borderless. */
  @media (forced-colors: active) {
    [part='base'] {
      forced-color-adjust: none;
      color: ButtonText;
    }
    .fill {
      background: ButtonFace;
      border: var(--glass-width-stroke) solid ButtonText;
    }
    :host(:state(variant-borderless)) .fill {
      background: transparent;
      border-color: transparent;
    }
    :host(:state(disabled)) [part='base'],
    :host(:state(disabled)) .fill {
      color: GrayText;
      border-color: GrayText;
    }
    .surface {
      display: none;
    }
  }
`;
