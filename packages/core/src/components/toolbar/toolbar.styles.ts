import { css } from 'lit';
import { toolbarBaseStyles } from '../../bases/toolbar-base';

/**
 * Styles of `glass-toolbar`: the zones of the toolbar base, with the sizes of the top bar. The bar is as high as its row
 * (the items: 44 on iOS, 36 on macOS) plus the padding below it (iOS 54, macOS 44, D10:154 / D10:367), and it keeps the
 * safe area above it clear (the status bar). `--glass-toolbar-inline-size` sets its width (default 100%).
 */
export const toolbarStyles = css`
  ${toolbarBaseStyles}
  :host {
    --_glass-toolbar-inline-size: var(--glass-toolbar-inline-size, 100%);
    --_glass-toolbar-padding-block-start: var(--glass-space-safe-area-top);
    --_glass-toolbar-min-block-size: calc(
      var(--glass-space-safe-area-top) + var(--glass-size-toolbar-item-height) + var(--glass-space-toolbar-block-end)
    );
  }
  /* iOS (P19, SwiftUI): principal items replace the navigation title, so with a visible centre item the title is not shown. */
  :host(:state(platform-ios):state(has-centre)) .title {
    display: none;
  }
`;
