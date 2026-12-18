/**
 * Helpers for the composed tree (light DOM, shadow roots and slots), used by the popover family to watch an anchor
 * and a host that may sit inside shadow roots. Pure functions, nothing runs at load (D: Q24).
 */

/** The parent in the composed tree: the assigned slot, the parent, or the host of a shadow root. `null` at the top. */
export function composedParent(node: Node): Node | null {
  const slot = (node as Element).assignedSlot;
  if (slot) return slot;
  const parent = node.parentNode;
  if (parent instanceof ShadowRoot) return parent.host;
  return parent;
}

/**
 * The roots that hold the given nodes and every root above them: each shadow root on the way up, then the document.
 * `scroll` and the transition and animation events are not composed, so they only reach the roots of their own tree:
 * a listener must sit on each of these to hear them.
 */
export function composedRoots(...nodes: Array<Node | null | undefined>): Array<Document | ShadowRoot> {
  const roots = new Set<Document | ShadowRoot>();
  for (const start of nodes) {
    let node: Node | null | undefined = start;
    while (node) {
      const root = node.getRootNode() as Document | ShadowRoot;
      if (!(root instanceof Document || root instanceof ShadowRoot)) break;
      roots.add(root);
      node = root instanceof ShadowRoot ? root.host : null;
    }
  }
  return [...roots];
}

/** Whether `ancestor` is `node` or above it in the composed tree. */
export function isComposedAncestor(ancestor: Node, node: Node): boolean {
  for (let current: Node | null = node; current; current = composedParent(current)) {
    if (current === ancestor) return true;
  }
  return false;
}
