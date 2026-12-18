import { css } from 'lit';

/**
 * Styles of `glass-icon-button`: the square shape and the icon. The looks come from `buttonLookStyles`
 * (bases/button-look-base.ts). The layers inside the inner button: the glass surface and the fill (look), then the
 * icon (or the spinner in its place).
 */
export const iconButtonStyles = css`
  /* A square: the side is the control height of the size, and at least the label line height, so it grows with the text
     scale like the text button (which has a minimum block size). One value for both axes keeps it square. The radius
     (iOS: capsule, so a circle; macOS large: circle; macOS small and medium: rounded rectangle) comes from the look. */
  [part='base'] {
    --glass-icon-button-side: max(var(--glass-size-control-height), var(--glass-font-button-label-line-height));
    flex: none;
    inline-size: var(--glass-icon-button-side);
    block-size: var(--glass-icon-button-side);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-button-label-size);
    line-height: var(--glass-font-button-label-line-height);
    font-weight: var(--glass-font-button-label-weight);
  }
  [hidden] {
    display: none !important;
  }

  .icon,
  .spinner {
    position: relative;
  }
  .icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    /* The icon is as large as the label text of a button. */
    --glass-icon-text-size: var(--glass-font-button-label-size);
  }
  /* A slotted icon (any element) takes the same size. */
  ::slotted(*) {
    --glass-icon-text-size: var(--glass-font-button-label-size);
  }
  /* The icon and the spinner follow the label colour (currentColor). */
  .spinner {
    flex: none;
    color: inherit;
    --glass-size-spinner: var(--glass-font-button-label-size);
  }
`;
