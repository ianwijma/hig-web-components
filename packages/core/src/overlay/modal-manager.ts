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
  /** Whether the exit motion runs: it is still on the stack, but about to close. */
  readonly closing: boolean;
  /** Lets go of the modal without events: the lock, the slot and the listeners. Used when its dialog left the document. */
  release(): void;
}

/** Open modals, the top one last. */
const stack: ManagedModal[] = [];

/**
 * Whether an open dialog has left the top layer without a `close` event: it is no longer in the document (a re-render
 * removed it), or it was moved (it keeps its `open` attribute but is no longer `:modal`). A dialog that the browser
 * closed has no `open` attribute and is still connected: its controller finishes through the `close` event.
 */
export function isDetached(dialog: HTMLDialogElement | null | undefined): boolean {
  return !dialog?.isConnected || (dialog.hasAttribute('open') && !dialog.matches(':modal'));
}

/**
 * Drops the modals whose dialog has left the top layer while the host stays: nothing else would ever take them off the
 * stack (see {@link isDetached}).
 */
function prune(): void {
  for (const modal of stack.slice()) {
    if (isDetached(modal.dialog)) modal.release();
  }
}

/** The hosts of the modals on the stack, bottom first. Does not prune. For tests and debugging. */
export function stackedHosts(): HTMLElement[] {
  return stack.map((modal) => modal.host);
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

/** Called after a modal left the stack. Used by a non-modal dialog that waits for the modals above it to go (see `setModal`). */
const leaveListeners: Array<() => void> = [];

/** Listens for modals that leave the stack. Returns the function that stops listening. */
export function onModalLeave(listener: () => void): () => void {
  leaveListeners.push(listener);
  return () => {
    const index = leaveListeners.indexOf(listener);
    if (index !== -1) leaveListeners.splice(index, 1);
  };
}

/** Whether a modal is open (a modal in its exit motion counts: it is on the stack until it closed). */
export function hasModal(): boolean {
  prune();
  return stack.length > 0;
}

/** Takes a modal off the stack, wherever it is. */
export function unregisterModal(modal: ManagedModal): void {
  const index = stack.indexOf(modal);
  if (index === -1) return;
  stack.splice(index, 1);
  for (const listener of [...leaveListeners]) listener();
}

/** The parent in the flat tree: the slot an element is assigned to, else the parent, and from a shadow root the host. */
function flatParent(node: Node): Node | null {
  if (node instanceof Element && node.assignedSlot) return node.assignedSlot;
  if (node instanceof ShadowRoot) return node.host;
  return node.parentNode;
}

/**
 * Whether `node` cannot be shown because of where it sits: a flat-tree ancestor is a `<dialog>` that is not open, or a
 * node is a child of a shadow host that has no slot for it (the dialog that held the slot was removed).
 */
export function inClosedDialog(node: Node): boolean {
  for (let next: Node | null = node; next; next = flatParent(next)) {
    if (next !== node && next instanceof HTMLDialogElement && !next.open) return true;
    const parent = next.parentNode;
    if (next instanceof Element && parent instanceof Element && parent.shadowRoot && !next.assignedSlot) return true;
  }
  return false;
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
 * it can open now. The caller closes them one by one and stops at the first one that refuses, and asks again after
 * each wait.
 *
 * A modal in its exit motion is never a parent to stack on: the new modal would stay in a dialog that is about to
 * close. When the host is inside one, only those are returned (the caller waits for them). Otherwise the parent is
 * the top modal that is not closing.
 */
export function modalsToClose(host: HTMLElement, opener: Element | null): ManagedModal[] {
  topModal();
  if (stack.length === 0) return [];
  const closingParents = stack.filter((modal) => modal.closing && flatContains(modal.dialog, host));
  if (closingParents.length > 0) return closingParents.reverse();
  const parent = stack.findLast((modal) => !modal.closing);
  if (parent && (flatContains(parent.dialog, opener) || flatContains(parent.dialog, host))) return [];
  return stack.slice().reverse();
}
