/**
 * The parent of a node in the flat tree: the slot a node is assigned to, else its
 * parent, and a shadow root continues at its host. Behaviour settings follow the
 * same path as CSS inheritance.
 */
export function flatTreeParent(node: Node): Node | null {
  const slot = (node as Element).assignedSlot;
  if (slot) return slot;
  const parent = node.parentNode;
  if (parent && parent.nodeType === 11 /* DOCUMENT_FRAGMENT_NODE */ && (parent as ShadowRoot).host) {
    return (parent as ShadowRoot).host;
  }
  return parent;
}

/**
 * The shadow hosts a node sits in, nearest first: each host reached by stepping out of its shadow root.
 * A host that is only an ancestor in the light tree (the node is its light child) is not listed.
 */
export function* shadowHostsAbove(node: Node): Generator<Element> {
  for (let current: Node | null = node; current; ) {
    const next: Node | null = flatTreeParent(current);
    const root: ParentNode | null = current.parentNode;
    if (next && !(current as Element).assignedSlot && root && root.nodeType === 11 && (root as ShadowRoot).host === next) {
      yield next as Element;
    }
    current = next;
  }
}
