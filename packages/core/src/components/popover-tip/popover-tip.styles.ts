import { css } from 'lit';

/**
 * The inner layout of a tip, shared by `glass-popover-tip` and `glass-inline-tip` (S09-b, S09-c): an accent icon at the
 * inline start, a bold title over a grey message, a small close button at the inline end, then a separator and a row
 * of text actions. Every length is logical, so right-to-left mirrors it.
 *
 * The markup it styles is a `.tip` grid with `.icon`, `.text` (`.title`, `.message`), `.dismiss`, `.separator` and
 * `.actions`. A slot that has no content collapses with its row: the component adds the class `empty` to `.icon`, and to
 * `.separator` and `.actions`, from the `slotchange` of the slot (see `slotHasContent`).
 *
 * Metrics are `--glass-tip-padding`, `--glass-tip-gap` and `--glass-tip-icon-size` (provisional, TipKit is not in the kit).
 */
export const tipLayoutStyles = css`
  .tip {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas:
      'icon text dismiss'
      'separator separator separator'
      'actions actions actions';
    align-items: start;
    padding: var(--glass-tip-padding);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    overflow-wrap: anywhere;
  }
  .icon {
    grid-area: icon;
    display: flex;
    align-items: center;
    justify-content: center;
    min-block-size: var(--glass-tip-icon-size);
    margin-inline-end: var(--glass-tip-gap);
    color: var(--glass-color-accent);
  }
  .icon ::slotted(*) {
    --glass-icon-text-size: var(--glass-tip-icon-size);
  }
  .text {
    grid-area: text;
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }
  .title {
    font-size: var(--glass-font-headline-size);
    line-height: var(--glass-font-headline-line-height);
    font-weight: var(--glass-font-headline-weight);
    letter-spacing: var(--glass-font-headline-tracking);
  }
  .message {
    /* The secondary label colour is 3.3:1 on the grey fill, so the grey moves toward the label colour to reach 4.5:1 (as the buttons do, G24b-s). */
    color: color-mix(in srgb, var(--glass-color-label-secondary) 50%, var(--glass-color-label));
    font-size: var(--glass-font-subheadline-size);
    line-height: var(--glass-font-subheadline-line-height);
    font-weight: var(--glass-font-subheadline-weight);
    letter-spacing: var(--glass-font-subheadline-tracking);
  }
  /* The small close button: a plain button with the secondary label colour, at the top inline end. */
  .dismiss {
    grid-area: dismiss;
    margin-inline-start: var(--glass-tip-gap);
    margin-block-start: calc(-1 * var(--glass-tip-gap) / 4);
    --_color: var(--glass-color-label-secondary);
  }
  .separator {
    grid-area: separator;
    block-size: var(--glass-width-separator);
    margin-block: var(--glass-tip-gap);
    background: var(--glass-color-fill-secondary);
  }
  .actions {
    grid-area: actions;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    gap: var(--glass-tip-gap);
  }
  /* An empty slot collapses with its row. */
  .empty {
    display: none;
  }
  @media (forced-colors: active) {
    .icon {
      color: CanvasText;
    }
    .message {
      color: CanvasText;
    }
    .separator {
      background: CanvasText;
    }
    .dismiss {
      --_color: ButtonText;
    }
  }
`;

/** Styles of `glass-popover-tip` on top of the base styles (layer, panel) and the tip layout. */
export const popoverTipStyles = css`
  :host {
    /* The tip is as wide as its content, up to the maximum (the popover maximum width). */
    inline-size: max-content;
    min-inline-size: 0;
  }
  .body {
    display: block;
    padding: 0;
  }
`;
