import { css, unsafeCSS } from 'lit';

export const KEY = Symbol('key');
export const SHARED = Symbol.for('glass.shared');
export const SIZES = Object.freeze({ small: 1, large: 2 });
export const reset = css`
  :host {
    color: ${unsafeCSS('red')};
  }
`;
