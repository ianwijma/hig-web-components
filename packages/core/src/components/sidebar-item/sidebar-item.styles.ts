import { css } from 'lit';

/**
 * Styles of `glass-sidebar-item` (S37). The row is a flex line: the icon, the label, the badge. The height and the radius follow
 * the `control-size` setting (`--glass-size-sidebar-row-height` and `-radius` aliases: macOS 24, 32, 36 and 5, 5, 8; iOS 44 and a
 * capsule for all three, the kit has one size). The icon follows the accent colour unless the author colours it. The indent of
 * a nested item comes from its `glass-disclosure-group`, which the sidebar sets to one level. Only logical properties are used, so
 * right-to-left text needs no code.
 */
export const sidebarItemStyles = css`
  :host {
    display: block;
    box-sizing: border-box;
    border-radius: var(--glass-size-sidebar-row-radius);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-sidebar-row-font-size);
    line-height: var(--glass-sidebar-row-line-height);
    font-weight: var(--glass-sidebar-row-font-weight);
    letter-spacing: var(--glass-font-body-tracking);
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
    -webkit-tap-highlight-color: transparent;
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
  }
  :host([hidden]) {
    display: none;
  }
  /* The clear level lays a dark dim under the content (set by the sidebar, which has the material tokens): light labels. */
  :host(:state(dimmed)) {
    --glass-color-label: var(--glass-material-clear-label);
    --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
    --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
    --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
    color: var(--glass-color-label);
  }
  .row {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: var(--glass-size-sidebar-row-height);
    margin: 0;
    padding-block: 0;
    padding-inline: var(--glass-space-sidebar-row-inline);
    border: 0;
    border-radius: inherit;
    background-color: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: start;
    text-decoration: none;
    cursor: inherit;
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    -webkit-appearance: none;
    appearance: none;
  }
  /* In a sidebar of links the native link (or button) is the focus target: the ring is drawn inside the row. */
  .row:is(a, button):focus-visible {
    outline: auto;
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
  }
  button.row:disabled {
    cursor: not-allowed;
  }
  .leading,
  .trailing {
    display: flex;
    flex: none;
    align-items: center;
  }
  /* The icon follows the accent colour; a colour the author sets on the icon wins over this inherited one. */
  .leading {
    color: var(--glass-color-accent);
  }
  ::slotted([slot='icon']) {
    margin-inline-end: var(--glass-space-sidebar-row-gap);
  }
  .content {
    flex: 1 1 auto;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }
  .trailing {
    color: var(--glass-color-label-secondary);
  }
  ::slotted([slot='badge']) {
    margin-inline-start: var(--glass-space-sidebar-row-gap);
  }
  :host(:state(pressed)) .row {
    background-color: var(--glass-color-fill-tertiary);
  }
  :host(:state(selected)) .row {
    background-color: var(--glass-color-fill-secondary);
  }
  :host(:state(disabled)) .row {
    opacity: var(--glass-opacity-disabled);
  }
  /* A native drag that the item accepts is over it: an accent ring, and a tint under it. Increase Contrast: a thicker ring. */
  :host(:state(drop-active)) .row {
    background-color: color-mix(in srgb, var(--glass-color-accent) 15%, transparent);
    box-shadow: inset 0 0 0 var(--glass-width-focus-ring) var(--glass-color-accent);
  }
  :host(:state(drop-active):state(more-contrast)) .row {
    background-color: color-mix(in srgb, var(--glass-color-accent) 25%, transparent);
    box-shadow: inset 0 0 0 calc(var(--glass-width-focus-ring) * 2) var(--glass-color-accent-solid);
  }
  /* Forced colours: the selection is the system highlight, the drop ring is an outline in the one system colour. */
  @media (forced-colors: active) {
    :host(:state(selected)) .row {
      forced-color-adjust: none;
      background-color: Highlight;
      color: HighlightText;
    }
    :host(:state(selected)) .leading,
    :host(:state(selected)) .trailing {
      color: inherit;
    }
    /* Selected is a fill, focus is a ring (in the text colour of the fill, so it shows on the selected row too), and a drop is a
       dashed ring in the highlight colour: the three can be told apart, also when they sit on one row. */
    :host(:focus-visible:not(:state(focus-ring-apple))) {
      outline: var(--glass-width-focus-ring) solid CanvasText;
    }
    :host(:state(selected):focus-visible:not(:state(focus-ring-apple))) {
      outline-color: HighlightText;
    }
    .row:is(a, button):focus-visible {
      outline: var(--glass-width-focus-ring) solid CanvasText;
    }
    :host(:state(selected)) .row:is(a, button):focus-visible {
      outline-color: HighlightText;
    }
    :host(:state(drop-active)) .row {
      background-color: transparent;
      box-shadow: none;
      outline: calc(var(--glass-width-focus-ring) * 2) dashed Highlight;
      outline-offset: calc(var(--glass-width-focus-ring) * -2);
    }
  }
  /* The Apple focus ring (the \`focusRing\` setting): accent at 50 percent, outside and inside the row. */
  :host(:state(focus-ring-apple):focus-visible) {
    outline: none;
  }
  :host(:state(focus-ring-apple):focus-visible) .row,
  :host(:state(focus-ring-apple)) .row:is(a, button):focus-visible {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple):focus-visible) .row,
    :host(:state(focus-ring-apple)) .row:is(a, button):focus-visible {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
  }
`;
