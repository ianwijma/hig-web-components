import { css } from 'lit';
import { buttonGroupStyles } from '../button-group/button-group.styles';

/**
 * Styles of `glass-toolbar-group` (S32): the button group's, plus the item height of the bar. A button sets its own
 * `--glass-size-control-height`, so the height the bar gives its items does not reach it by inheritance. The window toolbar
 * sets `--glass-toolbar-group-item-height` on its slotted items (S32-v); the group passes it on to the buttons in it. Where no
 * bar sets it the buttons get the control height the group itself inherits (kept in a second property: an unset variable makes
 * the declaration invalid at computed-value time, which gives the guaranteed-invalid value and not the inherited one, and a
 * fallback to the same property would be a cycle).
 */
export const toolbarGroupStyles = css`
  ${buttonGroupStyles}
  :host {
    --glass-toolbar-group-inherited-height: var(--glass-size-control-height);
  }
  ::slotted(*) {
    --glass-size-control-height: var(--glass-toolbar-group-item-height, var(--glass-toolbar-group-inherited-height));
  }
`;
