/**
 * Holds the page out of reach while a dialog that is not a native modal acts as one (S11). Internal: the modal layer is the only caller.
 *
 * A native modal makes the page inert, but it cannot be made non-modal again, and showing it again to switch loses the focus
 * of the field inside it (blur, focusout, `change`). A dialog that must switch while the user types is shown once, as a
 * non-modal dialog in the top layer, and this does the inert part: it sets `inert` on every sibling of the dialog and of each of
 * its ancestors in the flat tree (through slots and shadow roots), so only the dialog, its content and the path to it stay
 * reachable. The result is what `showModal()` gives: no focus, no click, out of the accessibility tree.
 *
 * Several layers can hold the same element (a sheet over a sheet): an element stays inert while any holder holds it, and the
 * attribute goes with the last one. An element that was inert before any hold is never touched. Elements that are added to the
 * parents later are made inert too (a toast, a route that renders late), as a native modal does. A holder can exempt elements
 * (the layers above it must stay reachable): see {@link InertHold.refresh}.
 *
 * Nothing runs at import (D: Q24): the table of holds is made at the first hold.
 */

/** Elements that have no box and nothing to reach: they keep their attributes. */
const SKIPPED: readonly string[] = ['script', 'style', 'link', 'meta', 'template', 'noscript', 'title', 'base', 'head'];

/** The holders of every element that this module made inert. */
let holds: Map<Element, Set<object>> | undefined;

/** A hold on the page outside one dialog. */
export interface InertHold {
  /** Lets go of everything this hold made inert (an element another holder has stays inert). Does nothing when called again. */
  release(): void;
  /** Looks at the page again: elements that are exempt now are let go, elements that are not exempt any more are held. */
  refresh(): void;
}

/**
 * Makes everything outside `dialog` inert, except the elements `exempt` says yes to (it is asked again at every
 * {@link InertHold.refresh} and for every element that is added later).
 */
export function inertOutside(dialog: HTMLElement, exempt: (element: Element) => boolean = () => false): InertHold {
  const table = (holds ??= new Map());
  const owner = {};
  const mine = new Set<Element>();
  let watchers: MutationObserver[] = [];
  let released = false;

  const hold = (element: Element): void => {
    if (mine.has(element) || SKIPPED.includes(element.localName) || exempt(element)) return;
    const others = table.get(element);
    if (others) {
      others.add(owner);
    } else {
      // Inert before any hold: the app's, never touched.
      if (element.hasAttribute('inert')) return;
      element.setAttribute('inert', '');
      table.set(element, new Set([owner]));
    }
    mine.add(element);
  };

  const drop = (element: Element): void => {
    mine.delete(element);
    const holders = table.get(element);
    if (!holders) return;
    holders.delete(owner);
    if (holders.size === 0) {
      table.delete(element);
      element.removeAttribute('inert');
    }
  };

  const sweep = (): void => {
    let node: Node = dialog;
    for (;;) {
      const parent = node.parentNode;
      if (!parent) break;
      const path = node;
      for (const sibling of Array.from(parent.children)) if (sibling !== path) hold(sibling);
      const watcher = new MutationObserver((records) => {
        for (const record of records) for (const added of Array.from(record.addedNodes)) if (added instanceof Element && added !== path) hold(added);
      });
      watcher.observe(parent, { childList: true });
      watchers.push(watcher);
      // In the flat tree an element that is assigned to a slot continues at the slot, a shadow root at its host.
      const slot: Node | null = node instanceof Element ? node.assignedSlot : null;
      node = slot ?? (parent instanceof ShadowRoot ? parent.host : parent);
    }
  };

  const stopWatching = (): void => {
    for (const watcher of watchers) watcher.disconnect();
    watchers = [];
  };

  sweep();

  return {
    release() {
      if (released) return;
      released = true;
      stopWatching();
      for (const element of [...mine]) drop(element);
    },
    refresh() {
      if (released) return;
      stopWatching();
      for (const element of [...mine]) if (exempt(element)) drop(element);
      sweep();
    },
  };
}
