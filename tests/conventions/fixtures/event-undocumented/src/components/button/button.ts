/**
 * @fires glass-reasonless
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  send(): void {
    this.dispatchEvent(new CustomEvent('glass-missing'));
    this.dispatchEvent(new CustomEvent('glass-reasonless'));
  }
}

/**
 * A JSDoc that is not on a class does not count.
 * @fires glass-filedoc - This line sits on a function.
 */
export function helper(): void {}

export class Other {
  send(target: EventTarget): void {
    target.dispatchEvent(new CustomEvent('glass-filedoc'));
  }
}
