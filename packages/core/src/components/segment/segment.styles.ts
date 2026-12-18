import { css } from 'lit';

/**
 * Styles of `glass-segment`. The segment draws nothing of its own: the control gives it the font, the colour and the room.
 * It centres its text or icon, and an icon is the size of the text.
 */
export const segmentStyles = css`
  :host {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    max-inline-size: 100%;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    /* An icon in the segment is as big as the text. */
    --glass-icon-text-size: var(--glass-size-segmented-text);
  }
  :host([hidden]) {
    display: none;
  }
  ::slotted(glass-tabler-icon) {
    flex: none;
  }
`;
