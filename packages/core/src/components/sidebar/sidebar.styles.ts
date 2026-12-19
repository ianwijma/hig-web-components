import { css } from 'lit';
import { focusRingStyles } from '../../interaction/focus-ring';
import { resizeDividerStyles } from '../../interaction/resize-handle';
import { materialTokenStyles } from '../../tokens/material.generated';

/**
 * Styles of `glass-sidebar` (S37). The host is a column of the width the sidebar has (`--_glass-sidebar-width`, set from the
 * `width` attribute or the width token) times `--glass-sidebar-reveal` (a motion channel, 1 open and 0 collapsed). The content
 * (`part="content"`) keeps its full width and is anchored at the trailing edge of the host, so while the host gets narrower the
 * content slides out toward the leading edge; the host cuts it. The resize handle sits on the trailing edge, outside that cut; a
 * collapsed sidebar has it on the leading edge. The glass is a `glass-surface` behind the list, floating and inset: the list
 * keeps the inset tokens from the edge of the glass. Only logical properties are used, so right-to-left text needs no code.
 */
export const sidebarStyles = [
  focusRingStyles,
  materialTokenStyles,
  resizeDividerStyles,
  css`
    :host {
      display: block;
      position: relative;
      box-sizing: border-box;
      flex: none;
      /* The default height is the room that is there (the parent's height, or the row of a flex container); an author sets \`block-size\` to change it. */
      block-size: 100%;
      align-self: stretch;
      /* Everything inside is positioned, so in a parent of auto height the sidebar would be empty: room for three rows is the least. An author overrides it. */
      min-block-size: calc(var(--glass-size-sidebar-row-height) * 3 + var(--glass-space-sidebar-inset-block-start) + var(--glass-space-sidebar-inset-block-end));
      inline-size: calc(var(--_glass-sidebar-width, var(--glass-size-sidebar-width)) * var(--glass-sidebar-reveal, 1));
      color: var(--glass-color-label);
      font-family: var(--glass-font-sans);
      -webkit-tap-highlight-color: transparent;
    }
    :host([hidden]) {
      display: none;
    }
    /* A fixed sidebar that collapsed with the focus inside holds the focus on the nav (no handle): no ring on a box of no size. */
    .nav:focus {
      outline: none;
    }
    /*
     * What the groups take from the sidebar. A custom property is substituted where it is declared: the groups have their own
     * platform, so the values are read here, on the sidebar, and inherited.
     */
    :host {
      --_glass-sidebar-indent: var(--glass-space-sidebar-indent);
      --_glass-sidebar-row-height: var(--glass-size-sidebar-row-height);
      --_glass-sidebar-font-size: var(--glass-sidebar-row-font-size);
      --_glass-sidebar-line-height: var(--glass-sidebar-row-line-height);
      --_glass-sidebar-font-weight: var(--glass-sidebar-row-font-weight);
    }
    /* Collapsed and at rest: no room at all. While the motion runs, the inline channel drives the width. */
    :host(:state(collapsed):not(:state(revealing))) {
      --glass-sidebar-reveal: 0;
    }
    /* The clear level lays a dark dim under the content: the labels take the light colours, like the surface does. */
    :host(:state(glass-dimmed)) {
      --glass-color-label: var(--glass-material-clear-label);
      --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
      --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
      --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
      color: var(--glass-color-label);
    }
    .nav {
      position: relative;
      display: block;
      box-sizing: border-box;
      inline-size: 100%;
      block-size: 100%;
    }
    /* The cut: the content is wider than the host while the sidebar opens and closes. */
    .content {
      position: absolute;
      inset-block: 0;
      inset-inline: 0;
      overflow: clip;
      border-radius: var(--glass-radius-sheet);
    }
    .content[hidden] {
      display: none;
    }
    .body {
      position: absolute;
      inset-block: 0;
      inset-inline-end: 0;
      box-sizing: border-box;
      inline-size: var(--_glass-sidebar-width, var(--glass-size-sidebar-width));
    }
    /*
     * At rest the content is as wide as the host, so a host that is narrower than its width (a page that squeezes it) lays the rows
     * out in that room and the icons at the leading edge stay. Only the motion keeps the full width, anchored at the trailing edge.
     */
    :host(:not(:state(revealing))) .body {
      inline-size: 100%;
    }
    /* The radius comes from the \`radius\` attribute of the surface (the sheet radius). */
    .surface {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    .list {
      position: relative;
      box-sizing: border-box;
      block-size: 100%;
      padding-inline: var(--glass-space-sidebar-inset-inline);
      padding-block-start: var(--glass-space-sidebar-inset-block-start);
      padding-block-end: var(--glass-space-sidebar-inset-block-end);
      /* The list scrolls inside the glass (a long sidebar), and the focus ring of a row stays inside the row. */
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    /* The groups of the sidebar look like rows: the text style of a row, and one indent per level (the group indents its content). */
    ::slotted(glass-disclosure-group) {
      --_glass-disclosure-indent: var(--_glass-sidebar-indent);
      --_glass-disclosure-row: var(--_glass-sidebar-row-height);
      font-size: var(--_glass-sidebar-font-size);
      line-height: var(--_glass-sidebar-line-height);
      font-weight: var(--_glass-sidebar-font-weight);
      /* A narrow sidebar wraps a long label (like the items), it does not cut it. */
      overflow-wrap: anywhere;
    }
    /* The clear level: the labels of the groups take the light colours too (items get them from the sidebar, one by one). */
    :host(:state(glass-dimmed)) ::slotted(glass-disclosure-group) {
      --glass-color-label: var(--glass-material-clear-label);
      --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
      --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
      --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
      color: var(--glass-color-label);
    }
    /* Increase Contrast: the edge of the glass gets a line. */
    :host(:state(more-contrast)) .content {
      outline: var(--glass-width-separator) solid var(--glass-color-separator);
      outline-offset: calc(var(--glass-width-separator) * -1);
    }
    /* The handle is the divider of the split view (S36): the line is drawn here, on the trailing edge of the glass. */
    [part='divider'] {
      inset-inline-end: calc(var(--_glass-divider-hit) / -2);
    }
    /* Collapsed: the handle stays at the leading edge, inside the host's box, so it can be dragged out. */
    :host(:state(collapsed):not(:state(revealing))) [part='divider'] {
      inset-inline-end: auto;
      inset-inline-start: 0;
    }
    @media (forced-colors: active) {
      .content {
        border: var(--glass-width-separator) solid CanvasText;
      }
    }
  `,
];
