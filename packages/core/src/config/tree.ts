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
 * The shadow hosts a node sits in, nearest first: the host of the shadow root the node belongs to, then the host of
 * the root that host belongs to, and so on. A host whose light child the node is (a slotted node) is not listed:
 * the node belongs to the tree the host lives in, not to the host's shadow tree.
 */
export function* shadowHostsAbove(node: Node): Generator<Element> {
  // The root of a detached tree is an element, and a detached `<a>` or `<area>` has a `host` (its URL host): only a shadow root counts.
  for (let root = node.getRootNode(); root.nodeType === 11 /* DOCUMENT_FRAGMENT_NODE */ && (root as ShadowRoot).host; root = (root as ShadowRoot).host.getRootNode()) {
    yield (root as ShadowRoot).host;
  }
}
