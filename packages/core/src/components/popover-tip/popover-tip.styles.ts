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
  /* The small close button: a grey circle with an X (kit look), at the top inline end. ::after grows the hit area to the hit target. */
  .dismiss {
    grid-area: dismiss;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    inline-size: var(--glass-tip-close-size);
    block-size: var(--glass-tip-close-size);
    margin-inline-start: var(--glass-tip-gap);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--glass-color-fill);
    color: var(--glass-color-label-secondary);
    font: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    --glass-icon-text-size: calc(var(--glass-tip-close-size) / 2);
  }
  .dismiss::after {
    content: '';
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: 50%;
    inline-size: max(100%, var(--glass-size-hit-target));
    block-size: max(100%, var(--glass-size-hit-target));
    transform: translate(-50%, -50%);
  }
  .dismiss:dir(rtl)::after {
    transform: translate(50%, -50%);
  }
  .dismiss:hover {
    background: color-mix(in srgb, var(--glass-color-fill) 80%, var(--glass-color-label));
  }
  .dismiss:active {
    background: color-mix(in srgb, var(--glass-color-fill) 60%, var(--glass-color-label));
  }
  .dismiss:focus-visible {
    outline: var(--glass-width-focus-ring) solid var(--glass-color-accent);
    outline-offset: var(--glass-width-focus-ring);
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
      background: ButtonFace;
      color: ButtonText;
      /* glass-allow-value: a forced-colours border must stay visible, the hairline token can round to nothing */
      border: 1px solid ButtonText;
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
