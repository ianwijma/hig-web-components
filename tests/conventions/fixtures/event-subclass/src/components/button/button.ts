import { MyEvent, SubEvent } from '../../events/my-event';

/**
 * @fires glass-other - The event named here is not the one dispatched below.
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  go(): void {
    this.dispatchEvent(new MyEvent());
    this.dispatchEvent(new SubEvent());
  }
}

/**
 * @fires glass-thing - Documented on the class that dispatches it.
 */
export class Documented {
  go(target: EventTarget): void {
    target.dispatchEvent(new MyEvent());
  }
}

export function makeFree(): Event {
  return new CustomEvent('glass-free');
}
