/**
 * Which presses belong to something inside a draggable element: a gesture of a container (swipe actions of a row, the back swipe of
 * a navigation stack) asks here at `pointerdown` and leaves the press alone. Pure functions, nothing runs at load (D: Q24).
 */

/** A press that starts on one of these is theirs: a field to type in, or a control that is dragged itself. */
const OWN_DRAG = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="switch"], [role="spinbutton"], [role="textbox"], [role="searchbox"], [role="combobox"]';
const OWN_DRAG_ROLES: readonly string[] = ['slider', 'switch', 'spinbutton', 'textbox', 'searchbox', 'combobox'];

/** A collection whose items the user can move in every direction. */
const REORDERABLE = 'glass-collection[reorderable]';

/** Something open over the page: a drag in it is not one of what lies below. */
const OVERLAY = 'dialog[open], [popover]:popover-open';

/** True when the press started on something that handles its own drag or typing, on the way from the target to `container`. */
export function startsOnOwnDrag(path: readonly EventTarget[], container: Element): boolean {
  for (const node of path) {
    if (node === container) return false;
    if (!(node instanceof Element)) continue;
    if (node.matches(OWN_DRAG)) return true;
    // The role of a glass element is on its `ElementInternals`, unless the author gave one.
    const role = (node as unknown as { internals?: ElementInternals }).internals?.role;
    if (node.localName.startsWith('glass-') && role != null && OWN_DRAG_ROLES.includes(role)) return true;
  }
  return false;
}

/**
 * True when a sideways drag from this press belongs to something between the target and `container`: what `startsOnOwnDrag` names, an
 * element with a sideways gesture of its own (its `touch-action` keeps the browser from panning sideways: a row with swipe actions, a
 * divider), a horizontal scroller, a reorderable collection, a draggable item, or an open dialog or popover.
 */
export function ownsSidewaysDrag(path: readonly EventTarget[], container: Element): boolean {
  if (startsOnOwnDrag(path, container)) return true;
  for (const node of path) {
    if (node === container) return false;
    if (!(node instanceof HTMLElement)) continue;
    // Its items lift after a long press, so it leaves `touch-action` to the browser and has to be named.
    if (node.matches(REORDERABLE)) return true;
    if (node.draggable &&!node.matches('a, img')) return true;
    if (node.matches(OVERLAY)) return true;
    const style = getComputedStyle(node);
    if (style.touchAction === 'none' || style.touchAction.startsWith('pan-y')) return true;
    if (node.scrollWidth > node.clientWidth && (style.overflowX === 'auto' || style.overflowX === 'scroll')) return true;
  }
  return false;
}
