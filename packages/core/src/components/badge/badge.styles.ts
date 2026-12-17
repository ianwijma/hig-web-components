import { css } from 'lit';

/**
 * Styles of `glass-badge`. The capsule is `--glass-size-badge-height-<size>` high (iOS 16 / 20 / 24, macOS 14 / 16 / 20, S05-c)
 * and one digit is a circle. A dot is `--glass-size-badge-dot-<size>`. No glass, no surface.
 *
 * Standalone, the capsule sits inline in the row. With something in the default slot (`anchored`) it overhangs the top
 * inline-end corner by half its height, and a longer number grows inward (S05-d). The offsets are logical, so the badge
 * mirrors in right-to-left text. The capsule never takes a pointer event: a tap on the part that overhangs a control
 * reaches the control.
 */
export const badgeStyles = css`
  :host {
    --_glass-badge-height: var(--glass-size-badge-height-medium);
    --_glass-badge-text: var(--glass-size-badge-text-medium);
    --_glass-badge-padding: var(--glass-size-badge-padding-medium);
    --_glass-badge-dot: var(--glass-size-badge-dot-medium);
    /* The red look (S05-e, S05-f): Apple's red, never lighter under Increase Contrast, with white text. */
    --_glass-badge-fill: var(--glass-color-red-solid);
    --_glass-badge-dot-fill: var(--glass-color-red-solid);
    /* glass-allow-value: the text on the red badge is white in both colour schemes (kit); there is no token for it */
    --_glass-badge-color: white;
    position: relative;
    display: inline-flex;
    vertical-align: middle;
  }
  :host([hidden]) {
    display: none;
  }
  :host([size='small']) {
    --_glass-badge-height: var(--glass-size-badge-height-small);
    --_glass-badge-text: var(--glass-size-badge-text-small);
    --_glass-badge-padding: var(--glass-size-badge-padding-small);
    --_glass-badge-dot: var(--glass-size-badge-dot-small);
  }
  :host([size='large']) {
    --_glass-badge-height: var(--glass-size-badge-height-large);
    --_glass-badge-text: var(--glass-size-badge-text-large);
    --_glass-badge-padding: var(--glass-size-badge-padding-large);
    --_glass-badge-dot: var(--glass-size-badge-dot-large);
  }
  /* plain: no fill, grey text (the primary label colour under Increase Contrast). A plain dot is a grey dot. */
  :host([variant='plain']) {
    --_glass-badge-fill: transparent;
    --_glass-badge-color: var(--glass-color-label-secondary);
    --_glass-badge-dot-fill: var(--glass-color-label-secondary);
  }
  :host([variant='plain']:state(more-contrast)) {
    --_glass-badge-color: var(--glass-color-label);
    --_glass-badge-dot-fill: var(--glass-color-label);
  }
  .badge {
    box-sizing: border-box;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    block-size: var(--_glass-badge-height);
    min-inline-size: var(--_glass-badge-height);
    padding-inline: var(--_glass-badge-padding);
    border-radius: var(--glass-radius-capsule);
    background: var(--_glass-badge-fill);
    color: var(--_glass-badge-color);
    font-family: var(--glass-font-sans);
    font-size: var(--_glass-badge-text);
    font-weight: var(--glass-font-body-weight);
    font-variant-numeric: tabular-nums;
    line-height: var(--_glass-badge-height);
    white-space: nowrap;
    /* A tap on a badge that overhangs a control goes to the control. */
    pointer-events: none;
  }
  /* One character is a circle: the padding is for longer content. */
  :host(:state(single)) .badge {
    padding-inline: 0;
  }
  :host(:state(dot)) .badge {
    --_glass-badge-height: var(--_glass-badge-dot);
    min-inline-size: 0;
    inline-size: var(--_glass-badge-dot);
    padding-inline: 0;
    background: var(--_glass-badge-dot-fill);
  }
  /* On something: half the badge overhangs the top inline-end corner (S05-d). */
  :host(:state(anchored)) .badge {
    position: absolute;
    inset-block-start: calc(var(--_glass-badge-height) / -2);
    inset-inline-end: calc(var(--_glass-badge-height) / -2);
  }
  .text {
    display: block;
  }
  /* A number reads left to right in right-to-left text too, so the limit is "99+" (S05-g). */
  .kind-number {
    direction: ltr;
    unicode-bidi: isolate;
  }
  /* A short text takes the direction of its own letters. */
  .kind-text {
    unicode-bidi: plaintext;
  }
  /* The dir setting (not the page) decides the corner, like the glyphs: the inset below follows the badge's own direction. */
  :host(:state(dir-rtl)) .badge {
    direction: rtl;
  }
  :host(:state(dir-ltr)) .badge {
    direction: ltr;
  }
  /* Read by assistive technology, not seen: the app's label (S05-h). */
  .label {
    position: absolute;
    /* glass-allow-value: a visually hidden box is one pixel, as everywhere (the live region of announce() does the same) */
    inline-size: 1px;
    /* glass-allow-value: same visually hidden box, second side */
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (forced-colors: active) {
    .badge {
      /* Only the badge: on the host it would be inherited by the slotted content. */
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      border: var(--glass-width-stroke) solid CanvasText;
    }
    :host([variant='plain']) .badge {
      background: transparent;
      border: 0;
    }
    :host(:state(dot)) .badge {
      background: CanvasText;
      border: 0;
    }
  }
`;
