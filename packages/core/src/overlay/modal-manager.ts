/**
 * The stack of open modals (G15b, D: G15b-a). Internal: the modal layer and `announce()` use it.
 *
 * The rule (D: G15b-a): a modal opened from inside the top modal stacks on top of it. "Inside" means the opener (the
 * focused element when `show()` is called, or the host of the new modal) is a flat-tree descendant of the dialog of
 * the top modal. A modal opened from anywhere else first closes the whole stack, top down, each one through its
 * `cancel` guard (`requestClose()`). When a guard refuses, nothing else changes and the new modal does not open.
 *
 * A dialog that is open without being modal (S11: an undimmed sheet, `setModal(false)`) keeps its place on the stack and
 * its parent, so it is closed with its parent and its own children are closed with it. It does not block: it is never
 * closed to make room for a modal that opens from the page (D: S11-o), a modal can be the parent of nothing it does not
 * contain, and it does not keep another dialog from becoming modal.
 *
 * Nothing runs at import (D: Q24): the stack is a plain module-level array.
 */

/** What the manager needs to know about an open modal. */
export interface ManagedModal {
  /** The `<dialog>` that is shown, modally or (see `native`) as a popover. */
  readonly dialog: HTMLDialogElement;
  /** Whether the dialog blocks the page. `false` while it is open without being modal. */
  readonly modal: boolean;
  /** Whether the dialog was opened with `showModal()` (`:modal`). `false` for a switchable dialog: it is a manual popover all along. */
  readonly native: boolean;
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
  /** Whether the dialog is never modal (a panel): a modal below it in the top layer keeps it out of reach. */
  readonly modeless?: boolean;
  /** Puts a dialog that is not modal above the others that are not modal. */
  raise?(): void;
}

/** One open dialog on the stack and the one it was opened in. */
interface Entry {
  readonly modal: ManagedModal;
  /** The dialog it stacks on (it was opened from inside it), `undefined` for one opened from the page. */
  parent: ManagedModal | undefined;
}

/** Open dialogs, in the order of the top layer: the top one last. */
const stack: Entry[] = [];

/**
 * Whether an open dialog has left the top layer without a `close` event: it is no longer in the document (a re-render
 * removed it), or it was moved (it keeps its `open` attribute but is no longer `:modal`, or no longer `:popover-open`
 * for one that is open without being modal). A dialog that the browser closed has no `open` attribute and is still
 * connected: its controller finishes through the `close` event. `native` is whether it was opened with `showModal()`.
 */
export function isDetached(dialog: HTMLDialogElement | null | undefined, native = true): boolean {
  return !dialog?.isConnected || (dialog.hasAttribute('open') && !dialog.matches(native ? ':modal' : ':popover-open'));
}

/**
 * Drops the modals whose dialog has left the top layer while the host stays: nothing else would ever take them off the
 * stack (see {@link isDetached}).
 */
function prune(): void {
  for (const { modal } of stack.slice()) {
    if (isDetached(modal.dialog, modal.native)) modal.release();
  }
}

/** The hosts of the modals on the stack, bottom first. Does not prune. For tests and debugging. */
export function stackedHosts(): HTMLElement[] {
  return stack.map((entry) => entry.modal.host);
}

/** The top dialog (modal or not), or `undefined` when none is open. */
export function topModal(): ManagedModal | undefined {
  prune();
  return stack[stack.length - 1]?.modal;
}

/** Whether `child` was opened inside `ancestor`, directly or through dialogs in between. */
function descendsFrom(child: Entry, ancestor: ManagedModal): boolean {
  for (let parent = child.parent; parent; parent = stack.find((entry) => entry.modal === parent)?.parent) {
    if (parent === ancestor) return true;
  }
  return false;
}

/**
 * The dialogs that were opened inside `modal` (its children and their children), the top one first: the order to close
 * them in. A dialog that was opened from the page later is above it in the top layer, but not one of them.
 */
export function modalsAbove(modal: ManagedModal): ManagedModal[] {
  prune();
  return stack
    .filter((entry) => descendsFrom(entry, modal))
    .map((entry) => entry.modal)
    .reverse();
}

/** Whether a dialog that blocks the page (a modal) is above `modal` in the top layer: `modal` cannot become modal under it. */
export function blockedAbove(modal: ManagedModal): boolean {
  prune();
  const index = stack.findIndex((entry) => entry.modal === modal);
  return index !== -1 && stack.slice(index + 1).some((entry) => entry.modal.modal);
}

/** Adds a modal on top of the stack, as a child of `parent` (see {@link parentFor}). */
export function registerModal(modal: ManagedModal, parent?: ManagedModal): void {
  if (stack.some((entry) => entry.modal === modal)) return;
  stack.push({ modal, parent });
  // A layer below that holds the page out of reach must let this one through (see `modalsOver`).
  notify();
}

/** Every dialog above `modal` on the stack (opened later, a child or not), the top one last. Does not prune. */
export function modalsOver(modal: ManagedModal): ManagedModal[] {
  const index = stack.findIndex((entry) => entry.modal === modal);
  return index === -1 ? [] : stack.slice(index + 1).map((entry) => entry.modal);
}

/** Moves a dialog to the top of the stack: it entered the top layer again (`ModalController.raise()`). Its parent stays. */
export function raiseModal(modal: ManagedModal): void {
  const index = stack.findIndex((entry) => entry.modal === modal);
  if (index === -1) return;
  stack.push(...stack.splice(index, 1));
  notify();
}

/** Called after a modal left the stack or a dialog on it changed between modal and not. Used by a dialog that waits to become modal (see `setModal`). */
const changeListeners: Array<() => void> = [];

/** Listens for modals that leave the stack or stop blocking. Returns the function that stops listening. */
export function onStackChange(listener: () => void): () => void {
  changeListeners.push(listener);
  return () => {
    const index = changeListeners.indexOf(listener);
    if (index !== -1) changeListeners.splice(index, 1);
  };
}

/** Tells the listeners that the stack changed (a dialog on it stopped blocking, for example). */
export function notifyStackChange(): void {
  notify();
}

function notify(): void {
  for (const listener of [...changeListeners]) listener();
}

/** Takes a modal off the stack, wherever it is. Its children get its parent. */
export function unregisterModal(modal: ManagedModal): void {
  const index = stack.findIndex((entry) => entry.modal === modal);
  if (index === -1) return;
  const [removed] = stack.splice(index, 1);
  for (const entry of stack) if (entry.parent === modal) entry.parent = removed!.parent;
  notify();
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
 * found by {@link parentFor}. Without one, every modal that blocks is closed; a dialog that is open without being
 * modal stays (D: S11-o), unless it is inside one that closes (that one closes it first).
 *
 * `blocks` is whether the dialog that opens is a modal. One that is not (a panel, S22) closes nothing.
 */
export function modalsToClose(host: HTMLElement, opener: Element | null, blocks = true): ManagedModal[] {
  prune();
  if (stack.length === 0) return [];
  const closingParents = stack.filter(({ modal }) => modal.closing && flatContains(modal.dialog, host)).map((entry) => entry.modal);
  if (closingParents.length > 0) return closingParents.reverse();
  if (!blocks || parentFor(host, opener)) return [];
  return stack
    .filter((entry) => entry.modal.modal)
    .map((entry) => entry.modal)
    .reverse();
}

/**
 * The dialog a modal that opens now stacks on: the top one, not closing, that holds the opener or the host, at or above
 * the top modal that blocks (below it everything is out of reach). `undefined` when it opens from the page.
 */
export function parentFor(host: HTMLElement, opener: Element | null): ManagedModal | undefined {
  prune();
  const topBlocking = stack.findLastIndex(({ modal }) => modal.modal && !modal.closing);
  const holds = ({ modal }: Entry): boolean => !modal.closing && (flatContains(modal.dialog, opener) || flatContains(modal.dialog, host));
  return stack.findLast((entry, index) => index >= topBlocking && holds(entry))?.modal;
}
