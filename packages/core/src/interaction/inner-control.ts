/**
 * Inner controls: tells a control the user can operate (a button, a link, an input, a glass control) from plain content.
 *
 * A list row and a collection item are selected by a click, but a click on a control inside them belongs to that control
 * (D: S13-m). Both ask {@link isControl} for each element between the event target and the row or item.
 *
 * Nothing here runs at load (D: Q24).
 */

/** Roles of a control that can be used on its own, so a click on it is not a click on the row. */
const CONTROL_ROLES: readonly string[] = [
  'button', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'textbox', 'searchbox', 'combobox', 'link',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'option',
];

/** Native elements a user can operate: a click or key on them is theirs. A `label` forwards its click to its control. */
export const NATIVE_CONTROLS = 'a[href], button, input, select, textarea, summary, label, [contenteditable]:not([contenteditable="false"])';

/** True for an interactive control: a native one, editable text, an element with a control role, or a glass control. */
export function isControl(element: Element): boolean {
  if (element.matches(NATIVE_CONTROLS)) return true;
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  // The role of a glass element is set on its `ElementInternals`, unless the author gave one.
  const given = element.getAttribute('role');
  if (given !== null) return CONTROL_ROLES.includes(given.trim().split(/\s+/)[0] ?? '');
  if (!element.localName.startsWith('glass-')) return false;
  const role = (element as unknown as { internals?: ElementInternals }).internals?.role;
  return role != null && CONTROL_ROLES.includes(role);
}

/**
 * The first control inside an element that the keyboard can reach, in document order, or null. A control that is disabled,
 * `hidden`, `inert` or has `tabindex="-1"` is skipped.
 */
export function firstFocusableControl(root: Element): HTMLElement | null {
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    // A label forwards its click to a control and takes no focus itself.
    if (!isControl(element) || element.matches('label') || element.hasAttribute('disabled')) continue;
    if (element.getAttribute('tabindex') === '-1') continue;
    const blocked = element.closest('[inert], [hidden]');
    if (blocked && root.contains(blocked)) continue;
    return element;
  }
  return null;
}
