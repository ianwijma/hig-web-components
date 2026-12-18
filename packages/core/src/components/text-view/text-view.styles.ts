import { css } from 'lit';

/**
 * The multi-line shape of the text view (S08), after the shared look of `textInputStyles`: the box grows with the rows
 * (`--_field-height: auto`), the corners are the small radius (12 on iOS, 6 on macOS) because a capsule would cut a
 * several-line box, and the textarea does not resize and scrolls inside.
 */
export const textViewStyles = css`
  :host {
    --_field-height: auto;
    --_field-radius: var(--glass-radius-small);
  }
  .field {
    align-items: flex-start;
    padding-block: var(--glass-space-text-field-gap);
    cursor: text;
  }
  .control {
    display: block;
    resize: none;
    overflow: auto;
    overflow-wrap: break-word;
    text-overflow: clip;
    cursor: text;
  }
  :host(:state(disabled)) .control {
    cursor: default;
  }
`;
