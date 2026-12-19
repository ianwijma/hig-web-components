import { css } from 'lit';
import { toolbarBaseStyles } from '../../bases/toolbar-base';

/**
 * Styles of `glass-window-toolbar`: the zones of the toolbar base, with the sizes of a macOS titlebar toolbar and its three
 * looks (`toolbar-style`). `unified` (default) is 52 high with the title in the row; `compact` is 38 high; `expanded` puts
 * the title in a row of 31 above the toolbar row of 44. The sizes are the macOS ones on both platforms (the window toolbar is a
 * macOS component).
 *
 * The window controls (the traffic lights) are never measured here: `--glass-space-titlebar-x` is where the usable area starts
 * (the room they take at the inline start; they stay at the left of the window in right-to-left text too, so there it is
 * reserved at the end), and the bar is at least `--glass-space-titlebar-height` high. Without titlebar insets both are 0 and
 * nothing is reserved.
 *
 * The bar's own empty area drags the window (`app-region: drag`, the unprefixed Electron value, and `-webkit-app-region`); the
 * items and the overflow button opt out. An inactive window shows the title in the tertiary label colour and the glass
 * items without tint (macOS does both). Dimming the whole bar needs the global `windowInactiveDim` setting.
 */
export const windowToolbarStyles = css`
  ${toolbarBaseStyles}
  :host {
    --_glass-toolbar-inline-size: var(--glass-window-toolbar-inline-size, 100%);
    --_glass-toolbar-padding-block-start: 0;
    --_glass-toolbar-padding-block-end: 0;
    --_glass-toolbar-min-block-size: max(var(--glass-size-window-toolbar-height), var(--glass-space-titlebar-height));
    /* The window controls are at the physical left: the room for them is at the inline start, or at the end in right-to-left text. */
    --_glass-window-toolbar-inset-start: var(--glass-space-titlebar-x);
    --_glass-window-toolbar-inset-end: var(--glass-space-window-toolbar-inline);
  }
  :host(:dir(rtl)) {
    --_glass-window-toolbar-inset-start: var(--glass-space-window-toolbar-inline);
    --_glass-window-toolbar-inset-end: var(--glass-space-titlebar-x);
  }
  :host([toolbar-style='compact']) {
    --_glass-toolbar-min-block-size: max(var(--glass-size-window-toolbar-height-compact), var(--glass-space-titlebar-height));
  }
  :host([toolbar-style='expanded']) {
    --_glass-toolbar-min-block-size: max(
      calc(var(--glass-size-window-toolbar-title-height) + var(--glass-size-window-toolbar-row-height)),
      var(--glass-space-titlebar-height)
    );
  }
  .base,
  :host(:state(size-class-horizontal-regular)) .base {
    --_glass-toolbar-padding-inline: var(--glass-space-window-toolbar-inline);
    column-gap: var(--glass-space-window-toolbar-gap);
    padding-inline-start: max(
      var(--_glass-toolbar-padding-inline),
      var(--_glass-toolbar-safe-start),
      var(--_glass-window-toolbar-inset-start)
    );
    padding-inline-end: max(
      var(--_glass-toolbar-padding-inline),
      var(--_glass-toolbar-safe-end),
      var(--_glass-window-toolbar-inset-end)
    );
    app-region: drag;
    -webkit-app-region: drag;
  }
  /* The title is at the inline start after the leading items, whatever the platform. */
  :host(:state(has-title)) .base {
    grid-template-columns: auto auto minmax(0, 1fr) auto;
    grid-template-areas: 'leading title centre trailing';
  }
  .title {
    grid-area: title;
    text-align: start;
  }
  /* Expanded: the title has a row of its own above the toolbar row, and the row is as high as its XL items. */
  :host([toolbar-style='expanded']) .base {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas:
      'title title title'
      'leading centre trailing';
    align-content: start;
  }
  :host([toolbar-style='expanded']) .title {
    display: flex;
    align-items: center;
    column-gap: var(--glass-space-window-toolbar-title-gap);
    min-block-size: var(--glass-size-window-toolbar-title-height);
  }
  :host([toolbar-style='expanded']:not(:state(has-title))) .title {
    display: none;
  }
  :host([toolbar-style='expanded']) .leading,
  :host([toolbar-style='expanded']) .items,
  :host([toolbar-style='expanded']) .trailing {
    min-block-size: var(--glass-size-window-toolbar-row-height);
  }

  /* Drag region: the empty area of the bar drags the window; the items slotted in it, and the overflow button, do not. The title
     stays part of the drag region (it is text, not a control). */
  ::slotted(:not([slot='title'])),
  .overflow {
    app-region: no-drag;
    -webkit-app-region: no-drag;
  }
  /* The items of the bar are 36 high (XL, D10:368; S32-v, confirmed by the owner on 2026-12-19), 24 in the compact style. The title is no item. */
  ::slotted(:not([slot='title'])),
  .overflow {
    --glass-size-control-height: var(--glass-size-window-toolbar-item-height);
    /* A slotted toolbar group hands this to the buttons in it (they set their own control height, so inheriting is not enough). */
    --glass-toolbar-group-item-height: var(--glass-size-window-toolbar-item-height);
  }
  :host([toolbar-style='compact']) ::slotted(:not([slot='title'])),
  :host([toolbar-style='compact']) .overflow {
    --glass-size-control-height: var(--glass-size-window-toolbar-item-height-compact);
    --glass-toolbar-group-item-height: var(--glass-size-window-toolbar-item-height-compact);
  }
  :host([drag-region='none']) .base {
    app-region: no-drag;
    -webkit-app-region: no-drag;
  }

  /* Inactive window (macOS does it always): the title takes the tertiary label colour and the glass items lose their tint. */
  :host(:state(window-inactive)) {
    --glass-accent: var(--glass-color-gray);
  }
  :host(:state(window-inactive)) .title {
    color: var(--glass-color-label-tertiary);
  }
  /* Dimming the items beyond that is the global windowInactiveDim setting. */
  :host(:state(window-inactive-dim)) .base {
    opacity: var(--glass-opacity-disabled);
  }
`;
