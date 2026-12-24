import { css } from 'lit';

/**
 * Styles of `glass-nav-stack` (S33). Every child is a screen and all screens lie on top of each other. The current one is in the flow,
 * so it gives a stack without a height of its own its size; the others are out of the flow. A screen that is not shown is
 * `visibility: hidden`, not `display: none`, so it keeps its scroll position.
 *
 * Layers: the screen below, the dim over it, the current screen; while a screen is popped, it and the dim lie over the current one.
 * The dim is an element of its own: an opacity on a screen would cut the glass in it off from what is behind it.
 *
 * The rules on the screens are `::slotted`, so every style the page sets on a screen wins.
 */
export const navStackStyles = css`
  :host {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    min-inline-size: 0;
    /* A screen slides in from the side: the stack cuts it off. */
    overflow: clip;
    background: var(--glass-color-background);
    color: var(--glass-color-label);
  }
  :host([hidden]) {
    display: none;
  }
  ::slotted(*) {
    position: absolute;
    inset: 0;
    z-index: 0;
    box-sizing: border-box;
    overflow: auto;
    /* What gets the focus must not stop under the navigation bar (WCAG 2.4.11). */
    scroll-padding-block-start: calc(
      var(--glass-space-safe-area-top) + var(--glass-size-toolbar-item-height) + var(--glass-space-toolbar-block-end)
    );
    background: var(--glass-color-background);
    /* The slide moves a screen with a translate, which makes it the containing block of its fixed children. It always is one. */
    contain: layout;
    visibility: hidden;
  }
  ::slotted([data-glass-screen-place]) {
    visibility: visible;
  }
  ::slotted([data-glass-screen-place='current']) {
    position: relative;
    inset: auto;
    grid-area: 1 / 1;
    min-inline-size: 0;
    min-block-size: 0;
    z-index: 2;
  }
  ::slotted([data-glass-screen-place='over']) {
    z-index: 4;
  }
  /* A screen that scrolls can be a Tab stop (Firefox and Chrome): its ring is drawn inside, because the stack cuts off what is outside. */
  ::slotted(:focus-visible) {
    outline-offset: calc(-1 * var(--glass-width-focus-ring));
  }
  /* The screen the stack itself moved the focus to is no Tab stop and nothing to operate. */
  ::slotted([tabindex='-1']:focus) {
    outline: none;
  }
  .dim {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: var(--glass-color-scrim);
    opacity: 0;
    pointer-events: none;
  }
  :host(:state(popping)) .dim {
    z-index: 3;
  }
`;
