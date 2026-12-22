import { css } from 'lit';
import { tableStyles } from '../table/table.styles';

/**
 * Styles of `glass-outline-view`: the table styles plus the first cell. The cell holds an indent (one `--glass-size-outline-indent`
 * per level above the first), the slot of the disclosure triangle (as wide as one indent step, so the text of a row without children
 * lines up with the text of a row with children) and the text. The triangle has the secondary label colour, and the colour of the
 * text on a selected row. Logical properties only, so the indent follows the text direction.
 */
export const outlineViewStyles = [
  tableStyles,
  css`
    .outline {
      display: flex;
      align-items: center;
      box-sizing: border-box;
      min-inline-size: 0;
      padding-inline-start: calc((var(--_glass-outline-level, 1) - 1) * var(--glass-size-outline-indent));
    }
    .toggle {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      inline-size: var(--glass-size-outline-indent);
      color: var(--glass-color-label-secondary);
    }
    /* The chevron is as big and as heavy as a macOS outline disclosure chevron; the glyph reads these two properties of its box. */
    glass-disclosure-triangle {
      --glass-icon-size: var(--glass-size-outline-disclosure);
      --glass-icon-stroke-width: var(--glass-width-outline-disclosure-stroke);
    }
    tbody > tr[aria-selected='true'] .toggle {
      color: inherit;
    }
    .text {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    @media (forced-colors: active) {
      .toggle {
        color: inherit;
      }
    }
  `,
];
