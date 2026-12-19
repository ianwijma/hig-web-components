import { css } from 'lit';
import { toolbarBaseStyles } from '../../bases/toolbar-base';

/**
 * Styles of `glass-bottom-toolbar`: the zones of the toolbar base, with the sizes of a bottom bar: padding 4 above, 28 at the
 * sides and 32 below on iPhone (402 by 84, D10:166), 4/10/10/10 in a regular width (the iPad bar, 500 by 58, D10:167). The
 * space below is at least the bottom safe area (the home indicator), and there is no title. `--glass-bottom-toolbar-inline-size`
 * sets the width (default 100%).
 */
export const bottomToolbarStyles = css`
  ${toolbarBaseStyles}
  :host {
    --_glass-toolbar-inline-size: var(--glass-bottom-toolbar-inline-size, 100%);
    --_glass-toolbar-padding-block-start: var(--glass-space-bottom-bar-block-start);
    --_glass-toolbar-padding-block-end: max(var(--glass-space-bottom-bar-block-end), var(--glass-space-safe-area-bottom));
    --_glass-toolbar-min-block-size: calc(
      var(--glass-space-bottom-bar-block-start) + var(--glass-size-bottom-bar-row) +
        max(var(--glass-space-bottom-bar-block-end), var(--glass-space-safe-area-bottom))
    );
  }
  .base {
    --_glass-toolbar-padding-inline: var(--glass-space-bottom-bar-inline);
  }
  :host(:state(size-class-horizontal-regular)) {
    --_glass-toolbar-padding-block-end: max(var(--glass-space-bottom-bar-block-end-regular), var(--glass-space-safe-area-bottom));
    --_glass-toolbar-min-block-size: calc(
      var(--glass-space-bottom-bar-block-start) + var(--glass-size-bottom-bar-row-regular) +
        max(var(--glass-space-bottom-bar-block-end-regular), var(--glass-space-safe-area-bottom))
    );
  }
  :host(:state(size-class-horizontal-regular)) .base {
    --_glass-toolbar-padding-inline: var(--glass-space-bottom-bar-inline-regular);
  }
  /* A bottom bar has no title: the slot is hidden whatever it holds, also on macOS. */
  .title,
  :host(:state(platform-macos):state(has-title)) .title {
    display: none;
  }
  :host(:state(platform-macos):state(has-title)) .base {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'leading centre trailing';
  }
`;
