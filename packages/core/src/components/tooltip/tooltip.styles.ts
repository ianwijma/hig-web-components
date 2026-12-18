import { css } from 'lit';

/**
 * Styles of `glass-tooltip`. The layer (placement, fade, flip) comes from `popoverStyles`. The host is the bubble: the
 * look sits on the host box, so the box that anchor positioning measures is the one that is drawn. Plain CSS, no
 * `glass-surface`: a blur, a thin border, a shadow. Tokens: `--glass-tooltip-*` (kit D10:412, macOS help tag; the
 * radius and the maximum width are placeholders).
 */
export const tooltipStyles = css`
  :host {
    /* A help tag only fades; it does not scale in. */
    --glass-popover-from-scale: 1;
    box-sizing: border-box;
    overflow: visible;
    padding: 0;
    inline-size: max-content;
    max-inline-size: var(--glass-tooltip-max-inline-size, var(--glass-tooltip-max-width));
    min-block-size: var(--glass-tooltip-min-height);
    border: var(--glass-width-stroke-tooltip) solid color-mix(in srgb, var(--glass-color-label) 18%, transparent);
    border-radius: var(--glass-tooltip-radius);
    background: color-mix(in srgb, var(--glass-color-background-secondary) 82%, transparent);
    -webkit-backdrop-filter: blur(var(--glass-tooltip-blur));
    backdrop-filter: blur(var(--glass-tooltip-blur));
    box-shadow: var(--glass-shadow-tooltip);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-tooltip-font-size);
    font-weight: var(--glass-tooltip-font-weight);
    line-height: var(--glass-tooltip-line-height);
    text-align: start;
  }
  /* Same weight as the layer rule that gives an anchored popover its radius and margin, and later, so it wins. */
  :host([data-glass-presentation='popover'][data-glass-anchored]) {
    margin: var(--glass-space-bar-gap);
    border-radius: var(--glass-tooltip-radius);
  }
  .panel,
  .body {
    border-radius: inherit;
  }
  .body {
    padding: var(--glass-tooltip-padding);
    overflow-wrap: anywhere;
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
  }

  /* Reduce Transparency: opaque, no blur. */
  :host(:state(reduced-transparency)) {
    background: var(--glass-color-background-secondary);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  /* Increase Contrast: a strong border and the primary label colour. */
  :host(:state(more-contrast)) {
    /* Browsers round a border to whole device pixels, so the step must be large enough to show. */
    border-width: calc(4 * var(--glass-width-stroke-tooltip));
    border-color: var(--glass-color-label);
    font-weight: var(--glass-font-footnote-weight-emphasized);
  }
  /* Forced colours: system colours and a visible border. */
  @media (forced-colors: active) {
    :host {
      /* glass-allow-value: a forced-colours border must stay visible, the hairline token can round to nothing */
      border: 1px solid CanvasText;
      background: Canvas;
      color: CanvasText;
      box-shadow: none;
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      forced-color-adjust: none;
    }
  }
`;
