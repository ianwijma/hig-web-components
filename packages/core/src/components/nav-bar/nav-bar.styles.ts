import { css } from 'lit';
import { toolbarStyles } from '../toolbar/toolbar.styles';

/**
 * Styles of `glass-nav-bar` (S33): the row of the top toolbar (`toolbarStyles`) and, on iOS, a large title below it.
 *
 * Collapse. Inside the scroller the browser does the work: the host is sticky with a negative offset as high as the large title
 * (`--_glass-nav-bar-large`), so the title scrolls away with the content, and the row is sticky inside the host, so it stays. No script
 * moves anything, so nothing lags behind the finger. When the bar lies over a scroller that does not hold it (`overlaid`), the title
 * is moved by `--_glass-nav-bar-collapse` (0 to 1, the scroll position). The same number fades the large title out in both cases.
 */
export const navBarStyles = css`
  ${toolbarStyles}
  :host {
    --_glass-toolbar-inline-size: var(--glass-nav-bar-inline-size, 100%);
    --_glass-nav-bar-large: 0;
    position: sticky;
    inset-block-start: 0;
    z-index: 1;
  }
  :host(:state(large-title)) {
    --_glass-nav-bar-large: calc(var(--glass-font-large-title-line-height) + var(--glass-space-toolbar-block-end));
    inset-block-start: calc(-1 * var(--_glass-nav-bar-large));
  }
  :host(:state(overlaid)) {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    /* What scrolls under the bar keeps the pointer; only the items take it. */
    pointer-events: none;
  }
  /* Every item is as high as the row: 44 on iOS, 36 on macOS (the kit's bar buttons). A slotted group hands it to its buttons. */
  .back,
  .overflow,
  ::slotted(*) {
    pointer-events: auto;
    --glass-size-control-height: var(--glass-size-toolbar-item-height);
    --glass-toolbar-group-item-height: var(--glass-size-toolbar-item-height);
  }
  /* Round items of this height join in a straight capsule only from a spacing of about 0.83 times their radius: the default of the
     group (16) leaves a wave between items of 44. */
  ::slotted(glass-toolbar-group),
  ::slotted(glass-button-group) {
    --glass-space-effect-group: calc(var(--glass-size-toolbar-item-height) / 2);
  }
  .header {
    display: block;
  }
  .row {
    position: sticky;
    inset-block-start: 0;
    z-index: 1;
  }
  /* iOS: the title is centred in the bar, not in the room the items leave, until it needs that room. */
  :host(:state(platform-ios):not(:state(has-centre))) .base {
    grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr);
  }
  /* The title fills its cell, so the empty item row beside it adds no width. */
  :host(:state(platform-ios):not(:state(has-centre))) .items {
    display: none;
  }
  .large {
    box-sizing: border-box;
    block-size: var(--_glass-nav-bar-large);
    padding-inline-start: max(var(--_glass-nav-bar-inline, var(--glass-space-bar-inline)), var(--_glass-toolbar-safe-start));
    padding-inline-end: max(var(--_glass-nav-bar-inline, var(--glass-space-bar-inline)), var(--_glass-toolbar-safe-end));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--glass-color-label);
    font-size: var(--glass-font-large-title-size);
    line-height: var(--glass-font-large-title-line-height);
    font-weight: var(--glass-font-large-title-weight-emphasized);
    letter-spacing: var(--glass-font-large-title-tracking);
    /* Gone when the text has left the space below the row: the padding under it is the last fifth. */
    opacity: calc(1 - 1.25 * var(--_glass-nav-bar-collapse, 0));
  }
  :host(:state(size-class-horizontal-regular)) .large {
    --_glass-nav-bar-inline: var(--glass-space-toolbar-inline-regular);
  }
  :host(:state(overlaid)) .large {
    translate: 0 calc(-100% * var(--_glass-nav-bar-collapse, 0));
  }
`;
