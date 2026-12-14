import { css } from 'lit';

export const styles = css`
  :host {
    display: inline-block;
    padding: var(--glass-space-control-block-medium) var(--glass-space-control-inline-medium);
    min-height: var(--glass-size-control-height);
    font-size: var(--glass-font-body-size);
    font-weight: var(--glass-font-body-weight);
    border-radius: var(--glass-radius-control);
    color: var(--glass-color-label);
    margin: 0;
    flex: 1 1 50%;
    border: var(--glass-width-separator) solid var(--glass-color-separator);
    /* glass-allow-value: escape hatch case, no token for this offset */
    outline-offset: 2px;
  }
`;
