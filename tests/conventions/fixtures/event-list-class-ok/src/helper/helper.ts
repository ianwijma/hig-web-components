/**
 * A helper class without a tagName.
 *
 * @fires glass-a - No native event fits.
 */
export class Helper {
  host = new EventTarget();

  send(): void {
    this.host.dispatchEvent(new CustomEvent('glass-a'));
  }
}
