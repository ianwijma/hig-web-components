import { css } from 'lit';
import { resizeDividerStyles } from '../../interaction/resize-handle';

/**
 * Styles of `glass-column-view`: a strip of columns that scrolls sideways, each a list that scrolls on its own, with a line and a resize
 * handle at its inline end. The rows are `glass-list-row`s of a macOS list (the accent highlight, grey in the columns that do not have
 * the focus); the row height, the text and the insets are handed down from here, so iOS keeps its own metrics with that look. Only
 * logical properties are used, so right-to-left text needs no code.
 */
export const columnViewStyles = [
  resizeDividerStyles,
  css`
    :host {
      --_glass-column-separator: var(--glass-color-separator);
      /* Read here, on the platform of the column view: the rows below are drawn as macOS rows and would read the macOS values. */
      --_glass-column-row-height: var(--glass-size-table-row-height);
      --_glass-column-row-inline: var(--glass-space-table-cell-inline);
      --_glass-column-font-size: var(--glass-font-body-size);
      --_glass-column-line-height: var(--glass-font-body-line-height);
      --_glass-column-tracking: var(--glass-font-body-tracking);
      display: block;
      box-sizing: border-box;
      background-color: var(--glass-color-background);
      color: var(--glass-color-label);
      font-family: var(--glass-font-sans);
      font-size: var(--glass-font-body-size);
      line-height: var(--glass-font-body-line-height);
    }
    :host([hidden]) {
      display: none;
    }
    :host(:state(more-contrast)),
    :host(:state(reduced-transparency)) {
      --_glass-column-separator: var(--glass-color-label-tertiary);
    }
    .base {
      position: relative;
      /* Its own stacking context: a column that fades out sits below the others, not below the background of the view. */
      isolation: isolate;
      display: flex;
      box-sizing: border-box;
      block-size: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: thin;
    }
    .column {
      position: relative;
      display: flex;
      flex: none;
      box-sizing: border-box;
      inline-size: var(--glass-size-column-view-width);
      min-inline-size: var(--glass-size-column-view-min);
      max-inline-size: var(--glass-size-column-view-max);
      border-inline-end: var(--glass-width-separator) solid var(--_glass-column-separator);
    }
    /* A column that goes away fades where it stood, below the one that takes its place. */
    .column[data-leaving] {
      position: absolute;
      inset-block: 0;
      z-index: -1;
      border-color: transparent;
      pointer-events: none;
    }
    .scroller {
      flex: 1 1 auto;
      min-inline-size: 0;
      box-sizing: border-box;
      padding: var(--glass-space-menu-block);
      overflow-x: hidden;
      overflow-y: auto;
      scrollbar-width: thin;
    }
    .list {
      --_glass-row-sep-main: 0;
      --_glass-row-sep-row: 0;
      background-color: transparent;
    }
    .row {
      --glass-size-row-height: var(--_glass-column-row-height);
      --glass-space-row-inline: var(--_glass-column-row-inline);
      --glass-space-row-block: 0;
      font-size: var(--_glass-column-font-size);
      line-height: var(--_glass-column-line-height);
      letter-spacing: var(--_glass-column-tracking);
    }
    .row::part(title) {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .preview {
      flex: 1 0 auto;
      box-sizing: border-box;
      inline-size: var(--glass-size-column-view-width);
      padding: var(--glass-space-content);
      overflow: auto;
    }
    .preview[hidden] {
      display: none;
    }
    /* The handle is centred on the line. On touch it is as wide as the minimum target, not the full one: it runs along the whole column
       and would take the taps of the chevrons beside it. */
    [part='divider'] {
      inset-inline-end: calc(var(--_glass-divider-hit) / -2);
    }
    @media (pointer: coarse) {
      :host {
        --_glass-divider-hit: var(--glass-size-hit-target-min);
      }
    }
  `,
];
