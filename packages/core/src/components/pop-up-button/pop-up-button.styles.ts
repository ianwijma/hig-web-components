import { css } from 'lit';

/**
 * Styles of `glass-pop-up-button`: its size and the icon of the chosen item. The row of content, the icon-only square and the
 * open highlight are `menuButtonBaseStyles` (bases/menu-button-base.ts); the looks are `buttonLookStyles`.
 *
 * The box is the pop-up size of the platform (iOS 65 x 44 PROVISIONAL, macOS 100 x 24, hig/10:293) at the medium control size.
 * Small and large take the height of their control size, and the width follows the content (the width is a minimum).
 */
export const popUpButtonStyles = css`
  :host {
    --_menu-button-width: var(--glass-size-pop-up-width);
    --_menu-button-height: var(--glass-size-pop-up-height);
  }
  :host(:state(control-size-small)),
  :host(:state(control-size-large)) {
    --_menu-button-height: var(--glass-size-control-height);
  }
  /* The copy of the icon of the chosen item, before its text. */
  .label > .chosen-icon {
    display: inline-block;
    vertical-align: middle;
    margin-inline-end: var(--glass-space-menu-button-gap);
    --glass-icon-text-size: var(--glass-menu-button-font-size);
  }
`;
