import { css } from 'lit';
import { effectGroupStyles } from '../effect-group/effect-group.styles';

/**
 * Styles of `glass-button-group` (S06): the styles of the effect group (its merged shapes sit behind the members), then the
 * layout. The group is an inline flex row or column with the gap token `--glass-space-button-group` (0px on iOS and macOS,
 * S06-f). Only logical properties: a row runs in the writing direction, so it is mirrored in RTL.
 */
export const buttonGroupStyles = [
  effectGroupStyles,
  css`
    :host {
      display: inline-flex;
      flex-direction: row;
      align-items: stretch;
      gap: var(--glass-space-button-group);
      vertical-align: middle;
    }
    :host([orientation='vertical']) {
      flex-direction: column;
    }
    /* Under Increase Contrast the group draws one outline around the merged shape: the glass buttons in it draw no border of their own (the buttons that do not merge keep theirs). */
    ::slotted(*) {
      --glass-button-group-border: transparent;
    }
    :host([hidden]) {
      display: none;
    }
  `,
];
