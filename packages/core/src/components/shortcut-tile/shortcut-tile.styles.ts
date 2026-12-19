import { css } from 'lit';

/**
 * Styles of `glass-shortcut-tile` (S46). The tile colour is `--_tile-color` (set from the `color` attribute on the fill layer,
 * the solid accent otherwise). The layers inside the inner button: the glass surface (`glass`), the fill, then icon and label.
 * The size, radius and padding are tokens (`--glass-size-shortcut-tile-*`, `--glass-radius-shortcut-tile`,
 * `--glass-space-shortcut-tile-*`); `--glass-shortcut-tile-width` and `--glass-shortcut-tile-height` win.
 */
export const shortcutTileStyles = css`
  :host {
    inline-size: var(--glass-shortcut-tile-width, var(--glass-size-shortcut-tile-width));
    /* The height is a minimum: bigger text (Dynamic Type, \`textScale\`) makes the tile taller and does not cut the label. */
    min-block-size: var(--glass-shortcut-tile-height, var(--glass-size-shortcut-tile-height));
  }

  [part='base'] {
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    align-self: stretch;
    gap: var(--glass-space-shortcut-tile-gap);
    padding: var(--glass-space-shortcut-tile-padding);
    border-radius: var(--glass-radius-shortcut-tile);
    /* glass-allow-value: the icon and the label on a colour tile are white in both colour schemes (Spotlight look); there is no token for it */
    color: white;
    font-family: var(--glass-font-sans);
    text-align: start;
    /* No \`overflow: hidden\` here: it would cut the touch hit area (the base's ::before) of a tile smaller than the hit target.
       The fill and the surface are round themselves and the label clips itself. */
  }

  .surface,
  .fill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  /* The colour is a custom property of the fill layer, so the hover and glass rules below read it there. */
  .fill {
    --_tile: var(--_tile-color, var(--glass-color-accent-solid));
    background: var(--_tile);
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /* glass-allow-value: hover lightens the tile towards white */
  :host(:state(hover)) .fill {
    background: color-mix(in srgb, var(--_tile) 88%, white);
  }
  :host(:state(pressed)) .fill {
    background: color-mix(in srgb, var(--_tile) 92%, black);
  }
  /* Glass: the colour tints the glass, so the rim of the glass still shows. */
  :host(:state(glass)) .fill {
    background: color-mix(in srgb, var(--_tile) 60%, transparent);
  }
  :host(:state(glass):state(hover)) .fill {
    background: color-mix(in srgb, var(--_tile) 70%, transparent);
  }
  :host(:state(glass):state(pressed)) .fill {
    background: color-mix(in srgb, var(--_tile) 80%, transparent);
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
  /* The icon is 24-ish, as large as the title text. */
  ::slotted([slot='icon']) {
    --glass-icon-text-size: var(--glass-font-title-2-size);
    color: inherit;
  }
  .label {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    max-inline-size: 100%;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    font-weight: var(--glass-font-footnote-weight-emphasized);
    letter-spacing: var(--glass-font-footnote-tracking);
  }
  :host(:state(platform-ios)) .label {
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    font-weight: var(--glass-font-subheadline-weight-emphasized);
    letter-spacing: var(--glass-font-subheadline-tracking);
  }
  [hidden] {
    display: none !important;
  }

  /* Disabled: the whole tile is dimmed, like the prominent fill of glass-button. */
  :host(:state(disabled)) [part='base'] {
    opacity: var(--glass-opacity-disabled);
  }

  /* Increase Contrast: a thin outline, because the colour may be close to the page. */
  :host(:state(more-contrast)) [part='base'] {
    outline: var(--glass-width-separator) solid var(--glass-color-label);
    outline-offset: calc(-1 * var(--glass-width-separator));
  }

  /* Forced colours: a plain framed button, no glass and no colour. */
  @media (forced-colors: active) {
    .surface {
      display: none;
    }
    [part='base'] {
      forced-color-adjust: none;
      border: var(--glass-width-separator) solid ButtonText;
      color: ButtonText;
    }
    .fill {
      background: ButtonFace;
    }
    :host(:state(hover)) .fill,
    :host(:state(pressed)) .fill,
    :host(:state(glass)) .fill {
      background: ButtonFace;
    }
    /* The states are told apart by system colours and edges, not by the (dropped) fill colours. */
    :host(:state(hover)) [part='base'] {
      border-color: Highlight;
    }
    :host(:state(pressed)) [part='base'] {
      border-color: Highlight;
      color: HighlightText;
    }
    :host(:state(pressed)) .fill {
      background: Highlight;
    }
    :host(:state(glass)) [part='base'] {
      border-style: dashed;
    }
    :host(:state(disabled)) [part='base'] {
      border-color: GrayText;
      color: GrayText;
      opacity: 1;
    }
  }
`;
