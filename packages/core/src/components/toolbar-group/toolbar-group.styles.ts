import { css } from 'lit';
import { buttonGroupStyles } from '../button-group/button-group.styles';

/**
 * Styles of `glass-toolbar-group` (S32): the button group's, plus the item height of the bar. A button sets its own
 * `--glass-size-control-height`, so the height the bar gives its items does not reach it by inheritance. The window toolbar
 * sets `--glass-toolbar-group-item-height` on its slotted items (S32-v); the group passes it on to the buttons in it. Where no
 * bar sets it the declaration is invalid at computed-value time and the buttons keep the value they inherit from the group.
 */
export const toolbarGroupStyles = css`
  ${buttonGroupStyles}
  ::slotted(*) {
    --glass-size-control-height: var(--glass-toolbar-group-item-height);
  }
`;
