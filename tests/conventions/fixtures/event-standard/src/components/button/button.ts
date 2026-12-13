/**
 * @fires glass-ok - Documented and listed, so it is fine.
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  go(): void {
    new CustomEvent('click');
    new KeyboardEvent('keydown');
    new MouseEvent('foo');
    new window.CustomEvent('input');
    new globalThis.CustomEvent('scroll');
    new globalThis.Event('change');
    new self.CustomEvent('glass-undoc');
    new KeyboardEvent('glass-kb');
    new CustomEvent('glass-ok');
  }
}
