import { LitElement, css, html } from 'lit';
import { property, state } from 'lit/decorators.js';
import { GlassPressEvent } from '../../events/press-event';
import { styles } from './button.styles';

const extra = css`
  :host([open]) {
    outline: none;
  }
`;

/**
 * @fires glass-press - A press needs the pointer position, which click does not carry.
 */
export class GlassButton extends LitElement {
  static readonly tagName = 'glass-button';
  static override styles = [styles, extra];

  @property({ type: Boolean, reflect: true }) accessor open = false;
  @state() private _x = 0;

  press(): void {
    this.dispatchEvent(new CustomEvent('glass-press', { bubbles: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
    this.dispatchEvent(new GlassPressEvent());
    this.dispatchEvent(new KeyboardEvent('keydown'));
  }

  override render() {
    const onPress = () => {
      this._x += 1;
      this.dispatchEvent(new CustomEvent(`glass-press`));
    };
    return html`<button @click=${onPress}><slot></slot></button>`;
  }
}
