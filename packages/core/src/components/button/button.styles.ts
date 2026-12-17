import { css } from 'lit';

/**
 * Styles of `glass-button`: the label-specific part. The looks (fills, colours, borders, disabled, forced colours)
 * come from `buttonLookStyles` in bases/button-look-base.ts.
 * The layers inside the inner button: the glass surface and the fill (look), then icon, spinner and label.
 */
export const buttonStyles = css`
  [part='base'] {
    gap: var(--glass-space-button-gap);
    min-block-size: var(--glass-size-control-height);
    padding-inline: var(--glass-space-button-inline);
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
`;
