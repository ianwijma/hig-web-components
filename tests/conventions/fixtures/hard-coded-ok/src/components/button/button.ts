import { css, svg } from 'lit';

export const a = css`
  :host {
    border-radius: 50%;
  }
  .x {
    border-radius: 50% 10%;
  }
  #face {
    color: var(--glass-color-label);
  }
  :host #fade {
    opacity: 1;
  }
  #add,
  #bad {
    margin: 0;
  }
  .y {
    clip-path: url(#add);
  }
`;
export const b = svg`<use href="#add"></use>`;

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
}
