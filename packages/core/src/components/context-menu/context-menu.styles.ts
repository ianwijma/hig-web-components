import { css } from 'lit';

/**
 * Styles of `glass-context-menu` on top of the menu styles: only the width differs. iOS is 250 wide (kit, S19), a menu is not
 * narrower than the macOS minimum of 184 (S10-e). Both come from the `context-menu-width` token.
 */
export const contextMenuStyles = css`
  :host {
    min-inline-size: var(--glass-size-context-menu-width);
  }
  :host(:state(platform-ios)) {
    inline-size: var(--glass-size-context-menu-width);
  }
`;
