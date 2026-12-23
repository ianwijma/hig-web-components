import { css } from 'lit';

/**
 * Styles of `glass-activity-view` (S21), next to the place and motion of `GlassAnchoredDialogBase`. Three shapes: the share sheet at the
 * bottom edge, the same content as a popover, and (custom state `menu`) the macOS share menu, a plain list. The sizes are the
 * `--glass-size-activity-*` tokens, the rows of the menu use the menu tokens.
 */
export const activityViewStyles = css`
  dialog[part='dialog'] {
    inline-size: min(var(--glass-size-activity-popover-width), calc(100% - 2 * var(--_margin)));
    border-radius: var(--glass-radius-popover);
  }
  :host(:state(placement-bottom)) dialog[part='dialog'] {
    --_margin: var(--glass-space-sheet-inset);
    inline-size: min(var(--glass-size-sheet-max-inline-size), calc(100% - 2 * var(--_margin)));
    border-radius: var(--glass-radius-sheet);
  }
  :host(:state(menu)) dialog[part='dialog'] {
    inline-size: min(var(--glass-size-menu-width), calc(100% - 2 * var(--_margin)));
    border-radius: var(--glass-radius-menu);
  }

  .body {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-block-size: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    gap: var(--glass-space-content);
    padding: var(--glass-space-content);
    border-radius: inherit;
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    letter-spacing: var(--glass-font-body-tracking);
  }
  :host(:state(menu)) .body {
    gap: 0;
    padding: var(--glass-space-menu-block);
  }
  .body [hidden] {
    display: none;
  }

  /* What is shared: the preview, the heading and where the link goes, and the close button. */
  .header {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--glass-space-activity-gap);
  }
  /* No preview: no gap for it either. */
  .preview:not(.filled) {
    display: none;
  }
  .preview {
    display: flex;
    flex: none;
  }
  ::slotted([slot='preview']) {
    inline-size: var(--glass-size-activity-preview);
    block-size: var(--glass-size-activity-preview);
    object-fit: cover;
    border-radius: var(--glass-radius-small);
  }
  .about {
    flex: 1 1 0;
    min-inline-size: 0;
  }
  .heading,
  .detail {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .heading {
    font-size: var(--glass-font-headline-size);
    line-height: var(--glass-font-headline-line-height);
    font-weight: var(--glass-font-headline-weight);
    letter-spacing: var(--glass-font-headline-tracking);
  }
  .detail {
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    letter-spacing: var(--glass-font-footnote-tracking);
  }
  .close {
    flex: none;
    --glass-radius-control: var(--glass-radius-capsule);
    /* The cross is in the label colour, like Apple's, so it is light on a dimmed clear level too. */
    --glass-color-accent-text: var(--glass-color-label);
  }

  /* The built-in activities: one row of round icons with a label. */
  .activities {
    flex: none;
    --glass-collection-item-min-size: var(--glass-size-activity-item-width);
  }
  /* A handful of items: nothing to gain from skipping the paint of the ones that are off screen. */
  glass-collection-item {
    content-visibility: visible;
  }
  .activity {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--glass-space-bar-gap);
    cursor: default;
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    letter-spacing: var(--glass-font-footnote-tracking);
    text-align: center;
  }
  .tile {
    display: grid;
    place-items: center;
    inline-size: var(--glass-size-activity-tile);
    block-size: var(--glass-size-activity-tile);
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-fill-tertiary);
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  glass-collection-item:active .tile {
    background: var(--glass-color-fill);
  }

  .error {
    flex: none;
    padding-inline: var(--glass-space-bar-gap);
    color: var(--glass-color-red-text);
    font-size: var(--glass-font-footnote-size);
    line-height: var(--glass-font-footnote-line-height);
    letter-spacing: var(--glass-font-footnote-tracking);
  }

  /* The actions of the app, and on macOS the built-in ones too: one row each. */
  .list {
    display: flex;
    flex-direction: column;
    flex: none;
  }
  .row,
  ::slotted(button) {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--glass-space-activity-gap);
    flex: none;
    inline-size: 100%;
    min-block-size: var(--glass-size-activity-row-height);
    margin: 0;
    padding-block: 0;
    padding-inline: var(--glass-space-bar-gap);
    border: 0;
    border-radius: var(--glass-radius-small);
    background: none;
    color: var(--glass-color-label);
    font: inherit;
    letter-spacing: inherit;
    text-align: start;
    cursor: default;
    -webkit-tap-highlight-color: transparent;
  }
  :host(:state(menu)) .row,
  :host(:state(menu)) ::slotted(button) {
    min-block-size: var(--glass-size-menu-item-height);
    border-radius: var(--glass-radius-menu-item);
  }
  .row:active,
  ::slotted(button:active) {
    background: var(--glass-color-fill);
  }
  @media (hover: hover) {
    .row:hover:not(:active),
    ::slotted(button:hover:not(:active, :disabled)) {
      background: var(--glass-color-fill-tertiary);
    }
  }
  ::slotted(button[button-role='destructive']) {
    color: var(--glass-color-red-text);
  }
  ::slotted(button:is(:disabled, [aria-disabled='true'])) {
    opacity: var(--glass-opacity-disabled);
  }

  @media (forced-colors: active) {
    .tile {
      border: var(--glass-width-stroke) solid CanvasText;
    }
    .row,
    ::slotted(button) {
      color: ButtonText;
    }
  }
`;
