import { css } from 'lit';
import { effectGroupStyles } from '../effect-group/effect-group.styles';

/**
 * Styles of `glass-button-group` (S06): the styles of the effect group (its merged shapes sit behind the members), then the
 * layout. The group is an inline flex row or column with the gap token `--glass-space-button-group` (0px on iOS and macOS,
 * S06-f). Only logical properties: a row runs in the writing direction, so it is mirrored in RTL.
 */
export const buttonGroupStyles = css`
  ${effectGroupStyles}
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
  /* Touch hit areas (44pt) must not grow over a neighbour: on the shared axis a member's hit area is exactly its own box, so a
     tap splits at the shared edge. The other axis may still grow. (The outer ends do not grow either: simple, and no overlap.) */
  ::slotted(*) {
    --glass-button-hit-inset-inline: 0px;
  }
  :host([orientation='vertical']) ::slotted(*) {
    --glass-button-hit-inset-inline: initial;
    --glass-button-hit-inset-block: 0px;
  }
  :host([hidden]) {
    display: none;
  }
`;
