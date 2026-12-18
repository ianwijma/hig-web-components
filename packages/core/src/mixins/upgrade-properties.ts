/**
 * Upgrade of properties that were set before the element was upgraded (S09).
 *
 * An app (or a framework) may create `<glass-popover>` before `define()` ran, and set `el.placement = 'top'` on it.
 * That puts an own data property on the instance, which then shadows the accessor of the class: the setter never
 * runs and the value is lost. Call `upgradeProperties(this, ['placement', ...])` in `connectedCallback`, before
 * the first update: each own property is deleted and its value is assigned again through the accessor.
 *
 * Importing this file does nothing (D: Q24).
 *
 * @example
 * override connectedCallback(): void {
 *   upgradeProperties(this, ['placement', 'closeLabel']);
 *   super.connectedCallback();
 * }
 */

/**
 * Re-assigns the properties that are own properties of the instance through the accessor of the class.
 * A name that is not an own property is left alone, so it is safe to call on every connect.
 *
 * @param element - The element that connects.
 * @param names - Property names to upgrade.
 */
export function upgradeProperties(element: HTMLElement, names: readonly string[]): void {
  for (const name of names) {
    if (!Object.prototype.hasOwnProperty.call(element, name)) continue;
    const value = (element as unknown as Record<string, unknown>)[name];
    delete (element as unknown as Record<string, unknown>)[name];
    (element as unknown as Record<string, unknown>)[name] = value;
  }
}
