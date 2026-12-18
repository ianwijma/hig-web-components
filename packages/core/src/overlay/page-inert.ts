/**
 * Holds the page out of reach while a dialog that is not a native modal acts as one (S11). Internal: the modal layer is the only caller.
 *
 * A native modal makes the page inert, but it cannot be made non-modal again, and showing it again to switch loses the focus
 * of the field inside it (blur, focusout, `change`). A dialog that must switch while the user types is shown once, as a
 * non-modal dialog in the top layer, and this does the inert part: it sets `inert` on every sibling of the dialog and of each of
 * its ancestors in the flat tree (through slots and shadow roots), so only the dialog, its content and the path to it stay
 * reachable. The result is what `showModal()` gives: no focus, no click, out of the accessibility tree.
 *
 * Elements that are added to those parents later are made inert too (a toast, a route that renders late). An element that
 * was inert already is left alone, and stays inert when this lets go. Nothing runs at import (D: Q24).
 */

/** Elements that have no box and nothing to reach: they keep their attributes. */
const SKIPPED: readonly string[] = ['script', 'style', 'link', 'meta', 'template', 'noscript', 'title', 'base', 'head'];

/**
 * Makes everything outside `dialog` inert. Returns the function that puts it back (only what this made inert), which does
 * nothing when it is called again.
 */
export function inertOutside(dialog: HTMLElement): () => void {
  const made = new Set<Element>();
  const watchers: MutationObserver[] = [];

  const mark = (element: Element): void => {
    if (SKIPPED.includes(element.localName) || element.hasAttribute('inert')) return;
    element.setAttribute('inert', '');
    made.add(element);
  };

  let node: Node = dialog;
  for (;;) {
    const parent = node.parentNode;
    if (!parent) break;
    const path = node;
    for (const sibling of Array.from(parent.children)) if (sibling !== path) mark(sibling);
    const watcher = new MutationObserver((records) => {
      for (const record of records) for (const added of Array.from(record.addedNodes)) if (added instanceof Element && added !== path) mark(added);
    });
    watcher.observe(parent, { childList: true });
    watchers.push(watcher);
    // In the flat tree an element that is assigned to a slot continues at the slot, a shadow root at its host.
    const slot: Node | null = node instanceof Element ? node.assignedSlot : null;
    node = slot ?? (parent instanceof ShadowRoot ? parent.host : parent);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const watcher of watchers) watcher.disconnect();
    for (const element of made) element.removeAttribute('inert');
    made.clear();
  };
}
