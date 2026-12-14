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
