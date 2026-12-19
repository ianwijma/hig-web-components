import { css } from 'lit';

/**
 * Styles of `glass-widget` (S46). They come after the card base styles. The size, radius and content margin of each family
 * are tokens (`--glass-size-widget-*`, `--glass-radius-widget*`, `--glass-space-widget-padding`) and the host custom
 * properties `--glass-widget-width`, `--glass-widget-height`, `--glass-widget-radius` and `--glass-widget-padding` win.
 * The rendering modes are the custom states `rendering-full-color`, `rendering-accented` and `rendering-vibrant`.
 * Only logical properties and tokens are used.
 */
export const widgetStyles = css`
  :host {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-small-width));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-small-height));
    --_glass-card-radius: var(--glass-widget-radius, var(--glass-radius-widget));
    --_glass-card-padding: var(--glass-widget-padding, var(--glass-space-widget-padding));
    inline-size: var(--_glass-widget-width);
    /* The height of the family is a minimum: bigger text (Dynamic Type, \`textScale\`) makes the card taller and does not cut the content. */
    min-block-size: var(--_glass-widget-height);
    display: flex;
    flex-direction: column;
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  /* The card fills the host, also when the host is taller than its content. */
  [part='base'] {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    block-size: auto;
  }
  [part='content'] {
    flex: 1 1 auto;
    block-size: auto;
  }
  :host([family='system-medium']) {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-medium-width));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-medium-height));
  }
  :host([family='system-large']) {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-large-width));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-large-height));
  }
  :host([family='system-extra-large']) {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-extra-large-width));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-extra-large-height));
  }
  /* The accessory families: the content fills the shape, so there is no content margin unless the app asks for one. */
  :host([family='accessory-circular']) {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-accessory-circular-size));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-accessory-circular-size));
    --_glass-card-radius: var(--glass-widget-radius, var(--glass-radius-capsule));
    --_glass-card-padding: var(--glass-widget-padding, 0);
    /* The circle keeps its shape: its content is a number or a gauge, cut at the edge. */
    block-size: var(--_glass-widget-height);
  }
  :host([family='accessory-rectangular']) {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-accessory-rectangular-width));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-accessory-rectangular-height));
    --_glass-card-radius: var(--glass-widget-radius, var(--glass-radius-widget-accessory));
    --_glass-card-padding: var(--glass-widget-padding, var(--glass-space-widget-accessory-padding));
  }
  /* The circle: a short content (a number) is centred. */
  :host([family='accessory-circular']) [part='content'] {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    overflow: hidden;
  }
  /* One line of text, no background. */
  :host([family='accessory-inline']) {
    --_glass-widget-width: var(--glass-widget-width, var(--glass-size-widget-accessory-inline-width));
    --_glass-widget-height: var(--glass-widget-height, var(--glass-size-widget-accessory-inline-height));
    --_glass-card-radius: var(--glass-widget-radius, 0);
    --_glass-card-padding: var(--glass-widget-padding, 0);
  }
  :host([family='accessory-inline']) [part='content'] {
    display: flex;
    align-items: center;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* The background slot: full bleed, cut by the corner. Only in full colour. */
  [part='background'] {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
    pointer-events: none;
  }
  [part='background'] slot::slotted(*) {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }
  [part='tint'] {
    display: none;
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }

  /* Accented (the tinted Home Screen look): the glass takes the accent colour, the content is monochrome, [widget-accentable] keeps colour. */
  :host(:state(rendering-accented)) [part='background'],
  :host(:state(rendering-vibrant)) [part='background'] {
    display: none;
  }
  /* A dark glass derived from the accent colour (the Home Screen tinted look): the same in light and dark. */
  :host(:state(rendering-accented)) [part='tint'] {
    display: block;
    /* glass-allow-value: the tinted look is dark glass in both colour schemes; black has no token */
    background: color-mix(in srgb, color-mix(in srgb, var(--glass-color-accent) 35%, black) 80%, transparent);
  }
  /* The content is monochrome light on the tint (white-ish text; there is no token for a fixed white). */
  :host(:state(rendering-accented)) [part='content'] {
    /* glass-allow-value: monochrome light content on the dark tint in both colour schemes */
    color: rgb(255 255 255 / 92%);
  }
  :host(:state(rendering-vibrant)) [part='content'] {
    /* glass-allow-value: vibrant content is white-ish on clear glass in both colour schemes */
    color: rgb(255 255 255 / 92%);
  }
  :host(:state(rendering-accented)) ::slotted(*),
  :host(:state(rendering-vibrant)) ::slotted(*) {
    filter: grayscale(1);
  }
  /* The accent tint: the accent colour lightened a little, so it reads on the dark glass. */
  :host(:state(rendering-accented)) ::slotted([widget-accentable]) {
    /* glass-allow-value: the accent is lightened towards white to read on the dark tint */
    color: color-mix(in srgb, var(--glass-color-accent) 75%, white);
    filter: none;
  }
  /* Apple draws an inline widget with no container in every mode. */
  :host([family='accessory-inline']) [part='tint'],
  :host([family='accessory-inline']) [part='background'] {
    display: none;
  }
  :host([family='accessory-inline']:state(rendering-accented)) [part='content'],
  :host([family='accessory-inline']:state(rendering-vibrant)) [part='content'] {
    /* glass-allow-value: inline text has no glass behind it, so it follows the label colour */
    color: inherit;
  }

  @media (forced-colors: active) {
    [part='background'],
    [part='tint'],
    :host(:state(rendering-accented)) [part='tint'] {
      display: none;
    }
    :host(:state(rendering-accented)) ::slotted(*),
    :host(:state(rendering-vibrant)) ::slotted(*) {
      filter: none;
    }
    /* The tint and the background are gone, so the modes differ by the edge of the card (solid, dashed, dotted). */
    :host(:state(rendering-accented)) [part='base'] {
      border-style: dashed;
    }
    :host(:state(rendering-vibrant)) [part='base'] {
      border-style: dotted;
    }
  }
`;
