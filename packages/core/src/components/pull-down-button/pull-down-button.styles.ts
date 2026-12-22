import { css } from 'lit';

/**
 * Styles of `glass-pull-down-button`: only its size. The row of content, the icon-only square and the open highlight are
 * `menuButtonBaseStyles` (bases/menu-button-base.ts); the looks are `buttonLookStyles`.
 *
 * The box is the pull-down size of the platform (iOS 65 x 44 PROVISIONAL, macOS 100 x 24, hig/10:293) at the medium control size.
 * Small and large take the height of their control size, and the width follows the content (the width is a minimum).
 */
export const pullDownButtonStyles = css`
  :host {
    --_menu-button-width: var(--glass-size-pull-down-width);
    --_menu-button-height: var(--glass-size-pull-down-height);
  }
  :host(:state(control-size-small)),
  :host(:state(control-size-large)) {
    --_menu-button-height: var(--glass-size-control-height);
  }
`;
