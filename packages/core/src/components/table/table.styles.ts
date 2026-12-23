import { css } from 'lit';
import { resizeDividerStyles } from '../../interaction/resize-handle';

/**
 * Styles of `glass-table` (and the base of `glass-outline-view`). A native `<table>` with a fixed layout, so the width of a column is
 * the width in its `<col>`. The header is sticky and a macOS-style table: secondary label colour, semibold, a line under it. Rows have a
 * line under them (stronger under Increase Contrast, S04-a) and the selected row is the accent fill with white text, grey while the
 * table does not have focus (S13-b, the same custom properties as `glass-list`). Only logical properties are used, so right-to-left text
 * needs no code.
 *
 * The focus ring of a row is drawn inside the row (a negative outline offset), so the cell edges do not clip it.
 */
export const tableStyles = [
  resizeDividerStyles,
  css`
    :host {
      --_glass-table-selection-bg: var(--glass-color-selection-inactive);
      --_glass-table-selection-text: var(--glass-color-label);
      --_glass-table-separator: var(--glass-color-separator);
      --_glass-table-header: var(--glass-size-table-header-height);
      display: block;
      box-sizing: border-box;
      color: var(--glass-color-label);
      font-family: var(--glass-font-sans);
      font-size: var(--glass-font-body-size);
      line-height: var(--glass-font-body-line-height);
      font-weight: var(--glass-font-body-weight);
      letter-spacing: var(--glass-font-body-tracking);
      background-color: var(--glass-color-background);
      -webkit-tap-highlight-color: transparent;
    }
    :host([hidden]) {
      display: none;
    }
    :host(:focus-within:not(:state(window-inactive))) {
      --_glass-table-selection-bg: var(--glass-color-accent);
      --_glass-table-selection-text: var(--glass-color-selection-text);
    }
    :host(:state(disabled)) {
      opacity: var(--glass-opacity-disabled);
    }
    :host(:state(more-contrast)) {
      --_glass-table-separator: var(--glass-color-label-tertiary);
    }
    :host(:state(selectable)) {
      user-select: none;
      -webkit-user-select: none;
    }
    .table {
      box-sizing: border-box;
      inline-size: 100%;
      border-collapse: separate;
      border-spacing: 0;
      table-layout: fixed;
      /* In quirks mode (a page without a doctype) a table does not inherit the font: it falls back to 16px and a normal line height, which
         makes a 20px row 22px. The cells take the text style of the host in every mode, so a row is as high as its token. */
      font: inherit;
    }
    th {
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
      box-sizing: border-box;
      block-size: var(--_glass-table-header);
      padding-block: 0;
      padding-inline: var(--glass-space-table-cell-inline);
      border-block-end: var(--glass-width-separator) solid var(--_glass-table-separator);
      background-color: var(--glass-color-background);
      /* The secondary label colour, as a macOS table header: about 3.4:1 on white, an axe exception in light mode (S16-e). */
      color: var(--glass-color-label-secondary);
      font-size: var(--glass-font-subheadline-size);
      line-height: var(--glass-font-subheadline-line-height);
      font-weight: var(--glass-font-subheadline-weight-emphasized);
      letter-spacing: var(--glass-font-subheadline-tracking);
      text-align: start;
      vertical-align: middle;
      white-space: nowrap;
      /* Nothing of a header leaves its cell: sticky cells paint over each other, so what spilled out of a narrow one would cover
         the resize handle of the cell before it. */
      overflow: clip;
    }
    th[data-align='center'],
    td[data-align='center'] {
      text-align: center;
    }
    th[data-align='end'],
    td[data-align='end'] {
      text-align: end;
    }
    .label {
      display: block;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sort {
      display: inline-flex;
      align-items: center;
      gap: var(--glass-space-disclosure-gap);
      box-sizing: border-box;
      max-inline-size: 100%;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      letter-spacing: inherit;
      cursor: default;
      appearance: none;
      -webkit-appearance: none;
    }
    /* An end-aligned column puts the sort indicator before the label (the inline start side), so the label ends where its numbers end. */
    th[data-align='end'] .sort {
      flex-direction: row-reverse;
      /* Not the baseline: the first item is now the icon, which has none, and the label would sit high. */
      vertical-align: middle;
    }
    .sort:disabled {
      cursor: not-allowed;
    }
    .sort:focus-visible {
      outline: auto;
      outline-offset: var(--glass-width-focus-ring);
    }
    /* Touch (S16-j, S16-k): the header is as high as the hit target. The sort button is its whole cell (the button itself is the
       target: Firefox does not hit-test a pseudo element that sticks out of a button in the block direction), and the resize handles
       lie on top of it, each centred on a column border. Where a handle lies the tap is the handle's, the rest is the sort button's.
       Where handles cover all of a cell it cannot be tapped to sort (keys and a screen reader still sort): with a handle on each
       side, a middle column of one hit target (44) or less and a last column of one and a half (66) or less. The first column has
       only its own half handle over it, so it keeps a strip at every width (18 at the minimum of 40). */
    @media (pointer: coarse) {
      :host {
        --_glass-table-header: max(var(--glass-size-table-header-height), var(--glass-size-hit-target));
      }
      /* The head is sticky as a whole and is the one stacking context: sticky cells would each be one, and the next cell would
         cover the half of a handle that reaches into it. */
      thead {
        position: sticky;
        inset-block-start: 0;
        z-index: 1;
      }
      /* The line under the header is drawn over the cell, not as its border, so the button has the full height. */
      th {
        position: relative;
        z-index: auto;
        overflow: visible;
        border-block-end-width: 0;
      }
      th::after {
        content: '';
        position: absolute;
        inset-block-end: 0;
        inset-inline: 0;
        border-block-end: var(--glass-width-separator) solid var(--_glass-table-separator);
        pointer-events: none;
      }
      th:has(> .sort) {
        padding-inline: 0;
      }
      th > .sort {
        display: flex;
        inline-size: 100%;
        block-size: var(--_glass-table-header);
        /* Room only at the side the label is aligned to: a narrow column needs the rest for its label. */
        padding-inline: var(--glass-space-table-cell-inline) 0;
      }
      th[data-align='center'] > .sort {
        justify-content: center;
        padding-inline: 0;
      }
      th[data-align='end'] > .sort {
        padding-inline: 0 var(--glass-space-table-cell-inline);
      }
      /* An end-aligned label ends where the half of the handle in its cell starts. */
      th[data-align='end']:has(> [part='divider']) > .sort {
        padding-inline-end: calc(var(--_glass-divider-hit) / 2);
      }
      /* The handle of the last column is inside it: an end-aligned or centred label ends before the handle. Never more
         than the cell has, so the button does not grow past a narrow column. The padding applies to end- and centre-aligned
         last columns only (S16-l). */
      th:last-child:is([data-align='end'], [data-align='center']):has(> [part='divider']) > .sort {
        padding-inline-end: min(var(--_glass-divider-hit), calc(100% - var(--glass-space-table-cell-inline)));
      }
      /* In a narrow column the sort indicator gives way before the label is cut. */
      .sort > .indicator {
        flex: 0 9999 auto;
        min-inline-size: 0;
      }
      /* Half in its own cell, half in the next one. The last column has no next cell: its handle stays inside. */
      th:not(:last-child) > [part='divider'] {
        inset-inline-end: calc(var(--_glass-divider-hit) / -2);
        max-inline-size: none;
      }
      /* The button fills the cell: its ring is drawn inside it, so the next cell does not cover it. */
      .sort:focus-visible {
        outline-offset: calc(var(--glass-width-focus-ring) * -1);
      }
    }
    .indicator {
      flex: none;
      inline-size: var(--glass-font-subheadline-size);
      block-size: var(--glass-font-subheadline-size);
      fill: none;
      stroke: currentColor;
      stroke-width: var(--glass-font-subheadline-icon-stroke);
      stroke-linecap: round;
      stroke-linejoin: round;
      opacity: 0;
      transition:
        opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
        transform var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    }
    th[aria-sort] .indicator {
      opacity: 1;
    }
    th[aria-sort='descending'] .indicator {
      transform: rotate(180deg);
    }
    /* Reduce Motion (Q12): the chevron does not turn, it only fades. No Motion: nothing moves. */
    :host(:state(motion-reduced)) .indicator {
      transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    }
    :host(:state(motion-none)) .indicator {
      transition: none;
    }
    /* A resize handle sits at the inline end of its header cell, inside the cell (on touch: across the border, above). */
    [part='divider'] {
      inset-inline-end: 0;
      /* A column narrower than the handle: the handle does not reach into the cell before it. */
      max-inline-size: 100%;
    }
    /* The header cell clips (with a fine pointer) and the head is at the edge of the table: the focus ring of a handle is drawn inside the
       handle, the way list rows draw theirs inside the row. */
    [part='divider']:focus-visible {
      outline-offset: calc(var(--glass-width-focus-ring) * -1);
    }
    td {
      box-sizing: border-box;
      block-size: var(--glass-size-table-row-height);
      padding-block: 0;
      padding-inline: var(--glass-space-table-cell-inline);
      border-block-end: var(--glass-width-separator) solid var(--_glass-table-separator);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      vertical-align: middle;
      transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
    }
    tbody > tr {
      outline-offset: calc(var(--glass-width-focus-ring) * -1);
      cursor: default;
      /* A row scrolled into view by the keyboard stops below the sticky header. */
      scroll-margin-block-start: var(--_glass-table-header);
    }
    tbody > tr[aria-disabled='true'] {
      opacity: var(--glass-opacity-disabled);
    }
    tbody > tr:focus-visible {
      outline: auto;
    }
    /* The line is not drawn under the highlight, nor on the row above it. */
    tbody > tr[aria-selected='true'] > td,
    tbody > tr:has(+ tr[aria-selected='true']) > td {
      border-block-end-color: transparent;
    }
    tbody > tr[aria-selected='true'] > td {
      background-color: var(--_glass-table-selection-bg);
      color: var(--_glass-table-selection-text);
    }
    @media (forced-colors: active) {
      tbody > tr[aria-selected='true'] > td {
        background-color: Highlight;
        color: HighlightText;
        forced-color-adjust: none;
      }
    }
    .live {
      position: absolute;
      /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
      inline-size: 1px;
      /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
      block-size: 1px;
      /* glass-allow-value: the one pixel box of the standard visually hidden pattern */
      margin: -1px;
      padding: 0;
      border: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
];
