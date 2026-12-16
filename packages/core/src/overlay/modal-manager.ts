/**
 * The stack of open modals (G15b, D: G15b-a). Internal: the modal layer and `announce()` use it.
 *
 * The rule (D: G15b-a): a modal opened from inside the top modal stacks on top of it. "Inside" means the opener (the
 * focused element when `show()` is called, or the host of the new modal) is a flat-tree descendant of the dialog of
 * the top modal. A modal opened from anywhere else first closes the whole stack, top down, each one through its
 * `cancel` guard (`requestClose()`). When a guard refuses, nothing else changes and the new modal does not open.
 *
 * Nothing runs at import (D: Q24): the stack is a plain module-level array.
 */

/** What the manager needs to know about an open modal. */
export interface ManagedModal {
  /** The `<dialog>` that is shown modally. */
  readonly dialog: HTMLDialogElement;
  /** The component that owns the dialog. */
  readonly host: HTMLElement;
  /** Asks the modal to close through its guard. Resolves `true` when it closed, `false` when the guard refused. */
  requestClose(): Promise<boolean>;
  /** Closes the modal without asking (and the ones above it). Resolves when it has closed. */
  close(): Promise<void>;
  /** Lets go of the modal without events: the lock, the slot and the listeners. Used when its dialog left the document. */
  release(): void;
}

/** Open modals, the top one last. */
const stack: ManagedModal[] = [];

/**
 * Drops the modals whose dialog is no longer in the document (a re-render removed it while the host stayed): they have
 * left the top layer, so nothing else would ever take them off the stack. Only `isConnected` counts: a dialog that the
 * browser closed is still connected, and its controller finishes through the `close` event.
 */
function prune(): void {
  for (const modal of stack.slice()) {
    if (!modal.dialog?.isConnected) modal.release();
  }
}

/** The top modal, or `undefined` when none is open. */
export function topModal(): ManagedModal | undefined {
  prune();
  return stack[stack.length - 1];
}

/** The modals that are open above `modal`, the top one first (the order to close them in). */
export function modalsAbove(modal: ManagedModal): ManagedModal[] {
  prune();
  const index = stack.indexOf(modal);
  return index === -1 ? [] : stack.slice(index + 1).reverse();
}

/** Adds a modal on top of the stack. */
export function registerModal(modal: ManagedModal): void {
  if (!stack.includes(modal)) stack.push(modal);
}

/** Takes a modal off the stack, wherever it is. */
export function unregisterModal(modal: ManagedModal): void {
  const index = stack.indexOf(modal);
  if (index !== -1) stack.splice(index, 1);
}

/** The parent in the flat tree: the slot an element is assigned to, else the parent, and from a shadow root the host. */
function flatParent(node: Node): Node | null {
  if (node instanceof Element && node.assignedSlot) return node.assignedSlot;
  if (node instanceof ShadowRoot) return node.host;
  return node.parentNode;
}

/** Whether `node` is `ancestor` or a flat-tree descendant of it. */
export function flatContains(ancestor: Node, node: Node | null): boolean {
  for (let next = node; next; next = flatParent(next)) {
    if (next === ancestor) return true;
  }
  return false;
}

/**
 * Makes room for a modal that is about to open. Returns the modals to close first (top down), or an empty list when
 * it can open now. The caller closes them one by one and stops at the first one that refuses.
 */
export function modalsToClose(host: HTMLElement, opener: Element | null): ManagedModal[] {
  const top = topModal();
  if (!top) return [];
  if (flatContains(top.dialog, opener) || flatContains(top.dialog, host)) return [];
  return stack.slice().reverse();
}
