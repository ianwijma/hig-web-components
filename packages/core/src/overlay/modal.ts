/**
 * Modal layer on the native `<dialog>` and `showModal()` (G15b, D: P6, G15b-a, G15b-b, G15b-c).
 *
 * The platform does the work: the top layer, a background that is out of reach (no focus, no click, out of the
 * accessibility tree, so no `inert` attribute is needed), the initial focus, Tab, and returning focus on close. This
 * file adds what it does not do reliably:
 *
 * - A `cancel` guard that holds. Esc, and what the controls do with it (clear a search field, close a picker or a
 *   popover), is the browser's, like in a plain `<dialog>`: the controller does not read the keyboard. A browser
 *   closes a dialog on the third Esc without a cancelable `cancel` (all three engines), so after each close request
 *   of the browser the controller sets `closedby="none"` for the rest of that task, which keeps the dialog open
 *   when the guard refuses, and restores it. Where `closedby` does not exist, the controller takes Esc itself, but
 *   only after the first refusal. Android Back cannot be intercepted (D: G15b-b): save a draft on `close`.
 * - `cancel` and `close` on the host. Native ones do not bubble and stop at the shadow root, so the controller
 *   dispatches plain `Event`s of the same shape on the host (not bubbling, not composed). `preventDefault()` on the
 *   host event keeps the modal open. There is no `glass-` event.
 * - `beforetoggle` and `toggle` on the host, as `ToggleEvent`s forwarded from the dialog (the native ones stop at the shadow
 *   root too). `beforetoggle` of an open is cancelable like the native one: preventing it makes `show()` resolve `false`.
 *   An engine without dialog toggle events (probed once at the first `show()`) gets the same events from the controller,
 *   at the same points.
 * - `exitMotion`: a component with motion of its own (a spring) hands it over, and the exit waits for it too.
 * - Where a browser lacks it: `closedby` (a pointer fallback for `any`, a prevented `cancel` for `none`) and
 *   `requestClose()` (a synthetic cancelable `cancel`). Autofocus inside slotted content or a nested shadow root is
 *   normalised, because Firefox and WebKit pick the first focusable instead.
 * - The root scroll lock (see `scroll-lock.ts`), the one-modal rule (see `modal-manager.ts`), focus return when the
 *   opener is gone, and an exit motion: `data-closing` fades the dialog and its backdrop, then `close()` runs.
 *
 * Nothing runs at import (D: Q24): listeners are added to the dialog while it is open, feature probes run in `show()`.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { css } from 'lit';
import { resolveSetting } from '../config/resolve';
import {
  blockedAbove,
  flatContains,
  inClosedDialog,
  isDetached,
  modalsAbove,
  modalsToClose,
  notifyStackChange,
  onStackChange,
  modalsOver,
  parentFor,
  raiseModal,
  registerModal,
  unregisterModal,
  type ManagedModal,
} from './modal-manager';
import { inertOutside, type InertHold } from './page-inert';
import { lockScroll } from './scroll-lock';

/** Who may close the modal besides the code: `any` (Esc and a click on the backdrop), `closerequest` (Esc and Back), `none`. */
export type GlassModalClosedBy = 'any' | 'closerequest' | 'none';

/** Options of {@link ModalController}. */
export interface ModalControllerOptions {
  /** The `<dialog>` in the render root of the host. Called when it is needed, so it can be rendered later. */
  dialog: () => HTMLDialogElement | null | undefined;
  /** Default `closerequest` (the browser default). Mirrored to the `closedby` attribute, with a script fallback where it is missing. */
  closedBy?: GlassModalClosedBy;
  /** Lock the page scroll while the modal is open. Default `true`. */
  scrollLock?: boolean;
  /** Where focus goes on close when the element that opened the modal is gone or cannot take focus. Default: leave it to the browser. */
  returnFocus?: () => HTMLElement | null | undefined;
  /**
   * Motion that the exit waits for besides the CSS transitions of the dialog (a spring that carries a drag velocity,
   * for example). Called once when the exit starts, after `data-closing` is set. The exit waits for it and for
   * `getAnimations()` together, at most 2 seconds. A rejection counts as done. Default: nothing.
   */
  exitMotion?: () => Promise<unknown>;
  /**
   * Read when the dialog opens. A switchable dialog can be made non-modal and modal again while it is open (see
   * {@link ModalController.setModal}) without the focus moving. It is shown once, as a non-modal dialog in the top layer
   * (a manual popover), and the controller itself holds what `showModal()` gives while it is modal: the inert page
   * ({@link inertOutside}), the scroll lock, `aria-modal`, Esc and light dismiss (the native `closedby` works on a non-modal
   * dialog too). A dialog that is not switchable is a native modal, and `setModal()` does nothing. Default: `false`.
   */
  switchable?: () => boolean;
  /**
   * Read when the dialog opens. A modeless dialog (a floating panel, S22) is never modal: it opens in the top layer like a
   * switchable one that is not modal (no inert page, no scroll lock, no scrim, no light dismiss, Esc only from inside), closes
   * no other dialog when it opens, and can be put on top again with {@link ModalController.raise}. Default: `false`.
   */
  modeless?: () => boolean;
  /** Called after the dialog became modal or non-modal by itself, or by `setModal()` (also the delayed one that waited for a modal above). */
  modalChanged?: () => void;
}

/** Attribute that is set while the exit motion runs. */
const CLOSING_ATTRIBUTE = 'data-closing';

/** Attribute that carries the resolved `motion` setting (`auto`, `full`, `reduced` or `none`) to the style. It is set on each open. */
const MOTION_ATTRIBUTE = 'data-glass-motion';

/** Attribute that is set on a second toggle before the next frame, so that toggle has no transition. */
const INSTANT_ATTRIBUTE = 'data-glass-instant';

/** The events of the dialog that a swap between modal and non-modal makes and the controller swallows. */
const SWAPPED_EVENTS = ['beforetoggle', 'toggle', 'close'] as const;

/** The longest the exit motion is waited for, in milliseconds. */
const EXIT_TIMEOUT_MS = 2000;

/** Whether the engine fires `beforetoggle` and `toggle` on a dialog. `undefined` until the first `show()` probes it. */
let nativeDialogToggle: boolean | undefined;

/**
 * Probes an engine for the toggle events of a dialog: a hidden dialog is opened and removed again, and `beforetoggle`
 * (which comes in the same task, `toggle` follows in a later one) tells. The two ship together, so one probe answers both.
 */
function probeDialogToggle(): boolean {
  const probe = document.createElement('dialog');
  let fired = false;
  probe.hidden = true;
  probe.addEventListener('beforetoggle', () => (fired = true));
  document.documentElement.append(probe);
  try {
    probe.show();
  } finally {
    probe.remove();
  }
  return fired;
}

/** What a close request that is under way remembers. */
interface Attempt {
  /** The `returnValue` it asked for. */
  readonly value: string | undefined;
  /** Whether the host kept the modal open. */
  refused: boolean;
}

/**
 * Modal behaviour for a custom element. Create it in the component constructor:
 * `readonly modal = new ModalController(this, { dialog: () => this.renderRoot.querySelector('dialog') })`, add
 * {@link modalStyles} to the component styles, and render a `<dialog>`.
 *
 * `show()` opens it, `requestClose()` asks it to close through the `cancel` guard, `close()` closes it without
 * asking. Listen to `cancel` (cancelable) and `close` on the host.
 */
export class ModalController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: ModalControllerOptions;
  /** `closed`, `open`, or `closing` (the exit motion runs). */
  #state: 'closed' | 'open' | 'closing' = 'closed';
  /** The dialog that listeners are on while the modal is open. */
  #dialog: HTMLDialogElement | null = null;
  /** The element that had focus when `show()` was called. */
  #opener: Element | null = null;
  #closedBy: GlassModalClosedBy = 'closerequest';
  #releaseScroll: (() => void) | null = null;
  /** The close request that is calling `requestClose` now, `null` for one that the browser started. */
  #attempt: Attempt | null = null;
  /** Counts closes, so an exit motion that was overtaken (reopened, finished, disconnected) does nothing. */
  #token = 0;
  /**
   * Counts calls of `show()`, `close()` and `requestClose()` (and the end of a session). Every call that waits (for
   * the guards or the exit of other modals) compares it afterwards: a call that was overtaken does nothing more and
   * resolves with what the last call made of the modal.
   */
  #intent = 0;
  /** Resolves, when the last call has finished, with whether the modal is open. What an overtaken call resolves with. */
  #latestOpen: Promise<boolean> = Promise.resolve(false);
  /** Whether the browser has `closedby` (probed at `show()`). */
  #nativeClosedBy = false;
  /** Without `closedby`: the host refused a close request, so the controller takes Esc from now on (see {@link #onKeydown}). */
  #takeOver = false;
  /** Watches the render root while open: a dialog that is removed by a re-render ends the session. */
  #observer: MutationObserver | null = null;
  /** `closedby="none"` is set for the rest of this task (see {@link #holdNative}). */
  #held = false;
  /** Puts `closedby` back after {@link #holdNative}, and takes its listeners off. */
  #restoreHeld: (() => void) | null = null;
  #releasing = false;
  #waiters: Array<(closed: boolean) => void> = [];
  /** `requestAnimationFrame` id while a toggle in this frame is not rendered yet, else 0. */
  #frame = 0;
  /** A pointer press on the backdrop started (the fallback of `closedby="any"`). */
  #pressedBackdrop = false;
  /** What the pointer listeners of the fallback are on: the dialog, or the document for a switchable one. */
  #pointerTarget: EventTarget | null = null;
  #returnValue = '';
  readonly #managed: ManagedModal;
  /** The dialog that the toggle forwarding listeners are on. */
  #toggleDialog: HTMLDialogElement | null = null;
  /** The host refused `beforetoggle` of the open that is under way. */
  #refused = false;
  /** Without native toggle events: `beforetoggle` of this close went to the host already. */
  #closeAnnounced = false;
  /** `false` while the dialog is open without being modal (see {@link setModal}). */
  #modal = true;
  /** This session is switchable: the dialog is a non-modal dialog in the top layer all along, and `#modal` is what the controller makes of it. */
  #emulated = false;
  /** This session is modeless: an emulated dialog that is never modal. */
  #modeless = false;
  /** {@link raise} runs. */
  #raising = false;
  /** Lets the page behind go again (it is inert while an emulated dialog is modal). */
  #inert: InertHold | null = null;
  /** Stops listening to the stack while the page is held (a layer that opens above must be let through). */
  #stopInertWatch: (() => void) | null = null;
  /** What the last call of {@link setModal} asked for: a swap to modal that waits for the modals above is still wanted. */
  #wantModal = true;
  /** The events of a swap are swallowed while this is set. */
  #swapping = false;
  /** `showModal()` of an open runs: its `beforetoggle` goes to the host even while {@link #swapping}. */
  #opening = false;
  #swapFrames = 0;
  #swapTimer: ReturnType<typeof setTimeout> | undefined;
  #swapFrame = 0;
  /** The `toggle` of the open reached no listener yet (a swap right after the open swallowed it): it is owed to the host. */
  #owedOpenToggle = false;
  /** Stops listening for modals that leave the stack (a swap to modal waits for them). */
  #stopWaiting: (() => void) | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, options: ModalControllerOptions) {
    this.#host = host;
    this.#options = options;
    const controller = this;
    this.#managed = {
      // Only read while the modal is on the stack, which is while the dialog is set.
      get dialog(): HTMLDialogElement {
        return controller.#dialog as HTMLDialogElement;
      },
      host,
      get modal(): boolean {
        return controller.#modal;
      },
      get native(): boolean {
        return !controller.#emulated;
      },
      get modeless(): boolean {
        return controller.#modeless;
      },
      get closing(): boolean {
        return controller.#state === 'closing';
      },
      requestClose: () => controller.requestClose(),
      close: () => controller.close(),
      release: () => controller.#release(),
      raise: () => controller.raise(),
    };
    host.addController(this);
  }

  /** Lit lifecycle: a dialog that was open when the host was removed has left the top layer, so a stale `open` attribute goes. */
  hostConnected(): void {
    const dialog = this.#options.dialog();
    if (dialog && dialog.hasAttribute('open') && !dialog.matches(':modal')) dialog.removeAttribute('open');
  }

  /**
   * Lit lifecycle: removing an open dialog drops it from the top layer without a `close` event, so this lets go
   * of the scroll lock, the stack slot and the listeners, and dispatches nothing (like the browser).
   */
  hostDisconnected(): void {
    if (this.#frame !== 0) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#dialog?.removeAttribute(INSTANT_ATTRIBUTE);
    this.#release();
  }

  /** Lit lifecycle: a re-render can have taken the dialog away while the host stays in the document. */
  hostUpdated(): void {
    this.#checkDialog();
  }

  /** Ends the session of a dialog that is no longer in the document, or no longer modal (moved): it has left the top layer, so no `close` comes. */
  #checkDialog(): void {
    if (this.#state === 'closed') return;
    // A switchable dialog is a popover all along: it has left the top layer when it is not `:popover-open` any more.
    if (isDetached(this.#dialog, !this.#emulated)) this.#release();
  }

  /** Lets go of an open modal without events (the host or its dialog left the document), after the ones above it. */
  #release(): void {
    // `modalsAbove()` prunes the stack, which asks this modal to release again.
    if (this.#state === 'closed' || this.#releasing) return;
    this.#releasing = true;
    try {
      this.#closeChildren();
    } finally {
      this.#releasing = false;
    }
    // A moved or removed dialog keeps `open` but has left the top layer: it would show as a plain dialog when it is put back.
    const dialog = this.#dialog;
    if (dialog?.hasAttribute('open') && !dialog.matches(':modal')) dialog.removeAttribute('open');
    this.#cleanup();
    this.#settle(true);
  }

  /** Whether the modal is open (false while the exit motion runs). */
  get open(): boolean {
    return this.#state === 'open';
  }

  /** Whether the dialog is open as a modal. `false` while it is open without being modal (see {@link setModal}). Always `true` when it is closed. */
  get modal(): boolean {
    return this.#modal;
  }

  /**
   * Makes an open dialog non-modal, or modal again, without closing it (an "undimmed" sheet: the page behind stays usable).
   * Only for a switchable dialog (see {@link ModalControllerOptions.switchable}); for any other it does nothing. Nothing
   * is shown again, so nothing moves: the focus (no `blur`, `focusout` or `change` on the field that has it), the scroll
   * positions, the form state and the iframes stay, and the host sees no `cancel`, `close`, `beforetoggle` or `toggle`. The
   * dialog stays in the top layer, so it stays above the page.
   *
   * - Non-modal: the page is not inert, the root scroll lock, the scrim and `aria-modal` are off, there is no light dismiss,
   *   and Esc asks `requestClose()` only while focus is inside the dialog (the controller takes it, the browser sends none).
   *   The dialog keeps its place on the modal stack and its parent: it closes with its parent, but it does not block (a modal
   *   that opens from the page stacks above it and does not close it).
   * - Modal: the page is inert, the scroll is locked, the scrim and `aria-modal` are on, and Esc and light dismiss are the
   *   browser's (`closedby`). While a modal is open above it, this waits until that one closed (or stopped being modal).
   *
   * Does nothing while the dialog is closed or closing.
   */
  setModal(modal: boolean): void {
    if (this.#modeless) return;
    this.#wantModal = modal;
    if (this.#state !== 'open' || !this.#dialog || !this.#emulated) return;
    if (modal === this.#modal) {
      this.#stopWaiting?.();
      this.#stopWaiting = null;
      return;
    }
    if (!modal) {
      this.#stopWaiting?.();
      this.#stopWaiting = null;
      this.#applyModal(false);
      return;
    }
    if (blockedAbove(this.#managed)) {
      // A modal is above (it opened while this one was non-modal): this one stays below until it is gone.
      this.#stopWaiting ??= onStackChange(() => queueMicrotask(() => this.#settleWanted()));
      return;
    }
    this.#applyModal(true);
  }

  /**
   * Puts an open dialog that is not modal above the other dialogs that are not modal (a panel that is clicked comes to the
   * front). The top layer has no order to set, so the dialog leaves it and enters it again: the host sees no event, the focus
   * and the scroll positions stay. The dialogs that were opened inside it stay above it. Does nothing when it is on top
   * already, when a modal is above it, and for a dialog that is modal.
   */
  raise(): void {
    const dialog = this.#dialog;
    if (this.#state !== 'open' || !dialog || !this.#emulated || this.#modal || this.#raising) return;
    const over = modalsOver(this.#managed);
    const children = modalsAbove(this.#managed);
    if (over.some((other) => other.modal) || over.every((other) => children.includes(other))) return;
    const focused = deepActiveElement();
    const inside = focused !== null && flatContains(dialog, focused);
    this.#holdSwap();
    // The focus events below can ask for a raise again (a panel comes to the front when it gets the focus).
    this.#raising = true;
    try {
      // `showPopover()` on a dialog moves the focus into it, which an inert dialog cannot take. With the focus inside, it is put back.
      const inert = dialog.inert;
      if (!inside) dialog.inert = true;
      dialog.hidePopover();
      dialog.showPopover();
      if (!inside) dialog.inert = inert;
      else if (focused instanceof HTMLElement && deepActiveElement() !== focused) focused.focus({ preventScroll: true });
      raiseModal(this.#managed);
    } finally {
      this.#raising = false;
    }
    for (const child of children.reverse()) child.raise?.();
  }

  /** The stack changed: the switch to modal that was waiting for the modals above can go on when none is left. */
  #settleWanted(): void {
    if (this.#state !== 'open' || !this.#wantModal || this.#modal || blockedAbove(this.#managed)) return;
    this.#stopWaiting?.();
    this.#stopWaiting = null;
    this.#applyModal(true);
  }

  /**
   * Makes a switchable dialog modal or not: the page is inert and the scroll locked while it is modal, and the hooks of
   * the styles (`data-glass-modal` for the scrim) and of the accessibility tree (`aria-modal`) follow. The dialog itself
   * is not touched (see {@link setModal}).
   */
  #applyModal(modal: boolean): void {
    const dialog = this.#dialog!;
    this.#modal = modal;
    this.#applyModalState(dialog);
    this.#applyClosedBy(dialog);
    // It stays on the stack, but blocks no more: a dialog below that waits to be modal can go on.
    if (!modal) notifyStackChange();
    this.#options.modalChanged?.();
  }

  /** Puts what a modal holds on or off the page and the dialog, as `#modal` says. */
  #applyModalState(dialog: HTMLDialogElement): void {
    if (this.#modal) {
      // A native modal has all of this from `showModal()`.
      if (this.#emulated) {
        dialog.setAttribute('data-glass-modal', '');
        dialog.setAttribute('aria-modal', 'true');
        // Dialogs above this one on the stack (a child, a sheet opened later, in a portal or beside it) stay reachable: the
        // elements that hold them are not made inert, now or when they open later.
        // A modeless one (a panel) is out of reach under a modal, as it is under a native one.
        this.#inert ??= inertOutside(dialog, (element) => modalsOver(this.#managed).some((above) => above.modeless !== true && flatContains(element, above.host)));
        this.#stopInertWatch ??= onStackChange(() => this.#inert?.refresh());
      }
      if (this.#options.scrollLock !== false && !this.#releaseScroll) this.#releaseScroll = lockScroll();
    } else {
      dialog.removeAttribute('data-glass-modal');
      dialog.removeAttribute('aria-modal');
      this.#letGoOfPage();
      this.#releaseScroll?.();
      this.#releaseScroll = null;
    }
  }

  #letGoOfPage(): void {
    this.#stopInertWatch?.();
    this.#stopInertWatch = null;
    this.#inert?.release();
    this.#inert = null;
  }

  /**
   * A dialog that was closed while it was non-modal still has the popover attribute and is still "showing" as one: the
   * attribute goes (or `showModal()` throws at the next open). Taking it away makes toggle events of its own, in some
   * engines in a later task, so it waits for the native `close` of the dialog (it comes after the real `toggle`) and swallows these.
   */
  #dropPopover(dialog: HTMLDialogElement): void {
    const drop = (): void => {
      if (!dialog.hasAttribute('popover') || dialog.open) return;
      this.#swapping = true;
      dialog.removeAttribute('popover');
      this.#holdSwap();
    };
    // Open still (the dialog was removed from the page): nothing was announced, nothing to wait for.
    if (dialog.open || !dialog.isConnected) {
      dialog.removeAttribute('popover');
      return;
    }
    // The real `close` and `toggle` of the close (their order differs between engines) go first.
    let waiting = nativeDialogToggle === false ? 1 : 2;
    const seen = (): void => {
      if (--waiting === 0) drop();
    };
    dialog.addEventListener('close', seen, { once: true });
    dialog.addEventListener('toggle', seen, { once: true });
    // An engine that sent one of them already, or none: a timer ends the wait.
    setTimeout(() => {
      dialog.removeEventListener('close', seen);
      dialog.removeEventListener('toggle', seen);
      drop();
    }, 150);
  }

  /** Swallows the events of a swap: the flag is cleared after a few frames, when the queued ones have come. */
  #holdSwap(): void {
    this.#swapping = true;
    this.#swapFrames = 3;
    cancelAnimationFrame(this.#swapFrame);
    clearTimeout(this.#swapTimer);
    const step = (): void => {
      if (--this.#swapFrames > 0) this.#swapFrame = requestAnimationFrame(step);
      else this.#endSwap();
    };
    this.#swapFrame = requestAnimationFrame(step);
    // A page in the background draws no frames: the flag must not stay.
    this.#swapTimer = setTimeout(() => this.#endSwap(), 250);
  }

  #endSwap(): void {
    if (!this.#swapping) return;
    this.#swapping = false;
    cancelAnimationFrame(this.#swapFrame);
    clearTimeout(this.#swapTimer);
    // The `toggle` of the open came in the swap and was swallowed with the others: the host gets it once, now.
    if (this.#owedOpenToggle) {
      this.#owedOpenToggle = false;
      if (this.#state !== 'closed') this.#dispatchToggle('toggle', 'closed', 'open');
    }
  }

  /** Capture listener on the dialog itself: the events of a swap go no further, to the host or to the controller. */
  readonly #swallow = (event: Event): void => {
    if (this.#swapping && !this.#opening && event.target === this.#toggleDialog) event.stopImmediatePropagation();
  };

  /**
   * Esc from inside the dialog, where the browser sends none: while the dialog is not modal, and while a dialog that is
   * not modal is open inside this modal one (the browser sends Esc to the last opened dialog, whose `closedby` is
   * `none`). The controller reads it then, only from inside the dialog, and asks `requestClose()` (the children first).
   * A child that took the Esc already prevented it.
   */
  readonly #onDialogKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (this.#modal && (modalsOver(this.#managed).length === 0 || blockedAbove(this.#managed))) return;
    const dialog = this.#dialog;
    if (!dialog || hasOpenPopover(dialog) || hasOpenPicker()) return;
    event.preventDefault();
    if (this.#closedBy !== 'none') void this.requestClose();
  };

  /** The value the last close came with. It is cleared when the modal opens again. */
  get returnValue(): string {
    return this.#returnValue;
  }

  /**
   * Opens the modal. First the stack rule (D: G15b-a): a modal opened from outside the open one closes it through its
   * guard, and when the guard refuses this resolves `false` and nothing changes. Resolves `true` when it is open.
   * Without another modal open it opens in the same task.
   */
  show(): Promise<boolean> {
    const intent = ++this.#intent;
    return this.#track(this.#show(intent));
  }

  /** Remembers what the last call made of the modal, for the calls it overtakes. */
  #track<T>(call: Promise<T>): Promise<T> {
    const open = (): boolean => this.open;
    this.#latestOpen = call.then(open, open);
    return call;
  }

  async #show(intent: number): Promise<boolean> {
    this.#checkDialog();
    if (this.#state === 'open') return true;
    const dialog = this.#options.dialog();
    if (!dialog || !this.#host.isConnected) return false;
    // A host inside a dialog that is closed cannot be shown (the dialog has no box): it would be left `:modal` with no size.
    // Also while its own exit motion runs: the dialog above it can be gone by now.
    if (inClosedDialog(this.#host)) return false;
    if (this.#state === 'closing') {
      // Open again while the exit motion runs: take the motion back.
      this.#token++;
      dialog.removeAttribute(CLOSING_ATTRIBUTE);
      this.#state = 'open';
      this.#applyClosedBy(dialog);
      this.#settle(false);
      return true;
    }
    const opener = deepActiveElement();
    const toClose = (): ManagedModal[] => modalsToClose(this.#host, opener, this.#options.modeless?.() !== true);
    // A modal in its exit motion is never a parent: wait for it. Its dialog is closed afterwards, and the check is made again below.
    for (let todo = toClose(); todo.length > 0; todo = toClose()) {
      for (const modal of todo) {
        const closed = await modal.requestClose();
        // A later call (a `close()` or another `show()`) decides.
        if (intent !== this.#intent) return this.#latestOpen;
        if (closed) continue;
        // A refusal, or the modal opened again meanwhile: when this host is inside it now, it is the parent.
        if (toClose().length > 0) return false;
        break;
      }
    }
    // Things can change while waiting for the guards.
    if (this.#state !== ('closed' as string)) return this.open;
    if (!this.#host.isConnected || this.#options.dialog() !== dialog) return false;
    if (inClosedDialog(this.#host)) return false;
    return this.#open(dialog, opener);
  }

  /**
   * Asks the modal to close. The `cancel` guard runs (the host can call `preventDefault()`). Resolves `true` when
   * the modal closed, `false` when the guard kept it open. A closed modal resolves `true`. A call that a later
   * `show()`, `close()` or `requestClose()` overtakes while it waits resolves with the outcome of that call.
   */
  requestClose(returnValue?: string): Promise<boolean> {
    if (this.#state === 'closed') return Promise.resolve(true);
    if (this.#state === 'closing') return this.#whenClosed();
    const intent = ++this.#intent;
    return this.#track(this.#requestClose(intent, returnValue));
  }

  async #requestClose(intent: number, returnValue: string | undefined): Promise<boolean> {
    // Ask the modals above this one top down, and stop at the first refusal. One that opened again meanwhile is asked too.
    for (let above = modalsAbove(this.#managed); above.length > 0; above = modalsAbove(this.#managed)) {
      for (const modal of above) {
        const closed = await modal.requestClose();
        if (intent !== this.#intent) return !(await this.#latestOpen);
        if (!closed) return false;
      }
    }
    this.#checkDialog();
    if (this.#state === 'closed') return true;
    if (this.#state === 'closing') return this.#whenClosed();
    const dialog = this.#dialog!;
    const attempt: Attempt = { value: returnValue, refused: false };
    this.#attempt = attempt;
    try {
      if (typeof dialog.requestClose === 'function') dialog.requestClose(returnValue);
      else dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    } finally {
      this.#attempt = null;
    }
    if (attempt.refused) return false;
    // A close the guard allowed has started the exit motion (or finished it) by now.
    return (this.#state as string) === 'closed' ? true : this.#whenClosed();
  }

  /**
   * Closes the modal without asking: no `cancel`. The exit motion runs, then `close` fires on the host. A modal that
   * is stacked above goes first. When one of them opens again meanwhile, or a later call overtakes this one, this
   * modal is not closed under it.
   */
  close(returnValue?: string): Promise<void> {
    const intent = ++this.#intent;
    return this.#track(this.#close(intent, returnValue));
  }

  async #close(intent: number, returnValue: string | undefined): Promise<void> {
    this.#checkDialog();
    if (this.#state === 'closed') return;
    // Modals stacked above this one go first, top down, without asking: a lower modal never closes under an open one.
    for (const modal of modalsAbove(this.#managed)) {
      await modal.close();
      if (intent !== this.#intent) {
        await this.#latestOpen;
        return;
      }
    }
    // A modal above that was opened again during its exit motion keeps this one open.
    if (modalsAbove(this.#managed).length > 0) return;
    this.#checkDialog();
    if (this.#state === 'open') this.#beginClose(returnValue);
    if ((this.#state as string) === 'closed') return;
    await this.#whenClosed();
  }

  /** Resolves when the modal has closed (`true`), or when the exit motion was taken back (`false`). */
  #whenClosed(): Promise<boolean> {
    return new Promise((resolve) => this.#waiters.push(resolve));
  }

  #settle(closed: boolean): void {
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const resolve of waiters) resolve(closed);
  }

  /** Opens the dialog. `false` when the host refused it in its `beforetoggle` listener (nothing changed then). */
  #open(dialog: HTMLDialogElement, opener: Element | null): boolean {
    // A dialog that was open when its host was removed keeps `open` but is not modal: `showModal()` would throw.
    if (dialog.hasAttribute('open') && !dialog.matches(':modal')) dialog.removeAttribute('open');
    this.#instantIfUnpainted(dialog);
    dialog.setAttribute(MOTION_ATTRIBUTE, resolveSetting(this.#host, 'motion'));
    dialog.removeAttribute(CLOSING_ATTRIBUTE);
    this.#closedBy = this.#options.closedBy ?? 'closerequest';
    // The previous value goes now, not when the modal closed, so the host can read it after `close`.
    dialog.returnValue = '';
    this.#returnValue = '';
    // Probed here, not at import (D: Q24): whether the engine fires `beforetoggle` and `toggle` on a dialog.
    nativeDialogToggle ??= probeDialogToggle();
    this.#refused = false;
    this.#closeAnnounced = false;
    this.#modeless = this.#options.modeless?.() === true;
    this.#modal = !this.#modeless;
    this.#wantModal = this.#modal;
    this.#emulated = this.#modeless || this.#options.switchable?.() === true;
    this.#owedOpenToggle = nativeDialogToggle;
    this.#listenToToggle(dialog);
    // A dialog that closed as a popover keeps the attribute until its `close` came (see #dropPopover): `showModal()` needs
    // it gone, and a switchable dialog starts from nothing too. Taking it away makes toggle events of its own, in some
    // engines in a later task: they are swallowed.
    if (dialog.hasAttribute('popover')) {
      this.#holdSwap();
      dialog.removeAttribute('popover');
    }
    // Without native events the host gets the same ones from here, at the same points.
    if (!nativeDialogToggle && this.#dispatchToggle('beforetoggle', 'closed', 'open')) return false;
    // The `beforetoggle` of this open is the host's, also while the events of a dropped `popover` are swallowed: the host
    // can refuse it. Its `toggle` comes later; when it is swallowed, the host gets it from {@link #endSwap}.
    this.#opening = true;
    try {
      if (this.#emulated) {
        // A switchable dialog is never shown as a native modal (which cannot become non-modal): `show()` opens it, and a manual
        // popover puts it in the top layer. The `beforetoggle` of the popover is not the host's: it is swallowed with the rest.
        dialog.setAttribute('popover', 'manual');
        dialog.show();
      } else {
        dialog.showModal();
      }
    } finally {
      this.#opening = false;
    }
    // A refusal that the engine could not honour (a `beforetoggle` that is not cancelable) is undone.
    if (this.#refused || !dialog.open) {
      if (dialog.open) dialog.close();
      dialog.removeAttribute('popover');
      this.#emulated = false;
      this.#modeless = false;
      this.#modal = true;
      return false;
    }
    if (this.#emulated) {
      this.#holdSwap();
      dialog.showPopover();
    }
    if (!nativeDialogToggle) this.#queueToggle('closed', 'open');
    this.#dialog = dialog;
    this.#opener = opener;
    this.#state = 'open';
    // Probed here, not at import (D: Q24). Chrome 134, Firefox 141 and Safari 27 have it, Safari 26.2 does not.
    const nativeClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    this.#nativeClosedBy = nativeClosedBy;
    // A switchable dialog is not a native modal, so no engine sends it a close request on Esc unless `closedby` exists:
    // without it the controller reads Esc itself from the start (guard, IME, popovers and pickers as for the take-over).
    this.#takeOver = this.#emulated && !nativeClosedBy;
    this.#applyClosedBy(dialog);
    dialog.addEventListener('cancel', this.#onCancel);
    dialog.addEventListener('close', this.#onClose);
    dialog.addEventListener('keydown', this.#onDialogKeydown);
    // Without `closedby` the controller takes Esc itself after a refusal. With it, Esc is left to the browser.
    if (!nativeClosedBy) document.addEventListener('keydown', this.#onKeydown);
    // `any` needs the pointer fallback without the `closedby` attribute, and while a dialog that is not modal is open
    // inside this one: the browser light-dismisses only the last opened dialog.
    // A switchable dialog has no backdrop that takes the pointer (the one of a popover is `pointer-events: none`): a press
    // anywhere outside it is the "backdrop", and the document hears it.
    if (this.#closedBy === 'any') {
      this.#pointerTarget = this.#emulated ? document : dialog;
      this.#pointerTarget.addEventListener('pointerdown', this.#onPointerDown as EventListener);
      this.#pointerTarget.addEventListener('pointerup', this.#onPointerUp as EventListener);
    }
    this.#applyModalState(dialog);
    // A modeless dialog belongs to a dialog only when it sits inside it, not when a button in there opened it.
    registerModal(this.#managed, parentFor(this.#host, this.#modeless ? null : opener));
    // A re-render that removes the dialog while the host stays ends the session (no `close` comes from the browser).
    this.#observer = new MutationObserver(() => this.#checkDialog());
    this.#observer.observe(dialog.getRootNode(), { childList: true, subtree: true });
    focusAutofocus(dialog);
    // A modal is open and this dialog is out of its reach: it cannot take the focus, and the browser took it from the modal.
    if (this.#modeless && opener instanceof HTMLElement && deepActiveElement() === null) opener.focus({ preventScroll: true });
    return true;
  }

  /** Puts the forwarding listeners on the dialog (once per dialog; they stay, because the native `toggle` of a close comes after it). */
  #listenToToggle(dialog: HTMLDialogElement): void {
    if (this.#toggleDialog === dialog) return;
    this.#toggleDialog?.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.#toggleDialog?.removeEventListener('toggle', this.#onToggle);
    // Before the forwarding listeners (the capture phase of the target comes first): the events of a swap go no further.
    for (const type of SWAPPED_EVENTS) this.#toggleDialog?.removeEventListener(type, this.#swallow, true);
    for (const type of SWAPPED_EVENTS) dialog.addEventListener(type, this.#swallow, true);
    dialog.addEventListener('beforetoggle', this.#onBeforeToggle);
    dialog.addEventListener('toggle', this.#onToggle);
    this.#toggleDialog = dialog;
  }

  /**
   * Dispatches `beforetoggle` or `toggle` on the host as a `ToggleEvent` (not bubbling, like `cancel` and `close`). Only
   * the `beforetoggle` of an open is cancelable, like the native one. Returns whether the host prevented it.
   */
  #dispatchToggle(type: 'beforetoggle' | 'toggle', oldState: string, newState: string): boolean {
    const init = { oldState, newState, cancelable: type === 'beforetoggle' && newState === 'open' };
    const forwarded = type === 'toggle' ? new ToggleEvent('toggle', init) : new ToggleEvent('beforetoggle', init);
    this.#host.dispatchEvent(forwarded);
    return forwarded.defaultPrevented;
  }

  /** The native `beforetoggle` of the dialog: forwarded; when the host prevents it, the native one is prevented (the dialog stays closed). */
  readonly #onBeforeToggle = (event: Event): void => {
    if (event.target !== this.#toggleDialog) return;
    const { oldState, newState } = event as ToggleEvent;
    if (this.#dispatchToggle('beforetoggle', oldState, newState)) {
      this.#refused = true;
      if (event.cancelable) event.preventDefault();
    }
  };

  /** The native `toggle` of the dialog: forwarded. */
  readonly #onToggle = (event: Event): void => {
    if (event.target !== this.#toggleDialog) return;
    const { oldState, newState } = event as ToggleEvent;
    if (newState === 'open') this.#owedOpenToggle = false;
    this.#dispatchToggle('toggle', oldState, newState);
  };

  /** Without native toggle events: the `toggle` event of a state, in a later task like the native one. */
  #queueToggle(oldState: string, newState: string): void {
    setTimeout(() => this.#dispatchToggle('toggle', oldState, newState), 0);
  }

  /** Without native toggle events: `beforetoggle` of a close, once, right before the dialog closes. */
  #synthesiseBeforeClose(): void {
    if (nativeDialogToggle !== false || this.#closeAnnounced) return;
    this.#closeAnnounced = true;
    this.#dispatchToggle('beforetoggle', 'open', 'closed');
  }

  /** Mirrors the `closedBy` option to the `closedby` attribute, where the browser has it. */
  #applyClosedBy(dialog: HTMLDialogElement): void {
    // A dialog that is not modal has no light dismiss (the page is in use), whatever `closedby` asks.
    if (this.#nativeClosedBy) dialog.setAttribute('closedby', this.#modal ? this.#closedBy : 'none');
  }

  /**
   * A browser close request arrived (Esc, Back, a click on the backdrop). From the third Esc without a user action
   * in between, all three engines close the dialog even when `cancel` was prevented, and fire it not cancelable.
   * `closedby="none"` while the event runs keeps the dialog open, so the guard can still refuse; it is set back in the
   * next task, so the next Esc is a native one again (controls, popovers and pickers keep Esc, like in a plain dialog).
   */
  #holdNative(): void {
    const dialog = this.#dialog;
    if (!dialog || !this.#nativeClosedBy || this.#closedBy === 'none' || this.#held) return;
    dialog.setAttribute('closedby', 'none');
    this.#held = true;
    const token = this.#token;
    const restore = (): void => {
      if (!this.#held) return;
      this.#held = false;
      this.#restoreHeld = null;
      clearTimeout(timer);
      document.removeEventListener('keydown', restore, true);
      document.removeEventListener('pointerdown', restore, true);
      // Closing (the exit motion runs), closed or reopened since: nothing to restore, `#open()` sets it again.
      if (token === this.#token && this.#state === 'open' && this.#dialog === dialog) this.#applyClosedBy(dialog);
    };
    // The next task. Input is handled before timers, so the next key or press (a quick second Esc) restores it first.
    const timer = setTimeout(restore, 0);
    document.addEventListener('keydown', restore, true);
    document.addEventListener('pointerdown', restore, true);
    this.#restoreHeld = restore;
  }

  /** Starts the exit motion, then closes. The `close` event of the dialog finishes it. */
  #beginClose(returnValue: string | undefined): void {
    const dialog = this.#dialog!;
    const token = ++this.#token;
    this.#state = 'closing';
    this.#instantIfUnpainted(dialog);
    dialog.setAttribute(CLOSING_ATTRIBUTE, '');
    void this.#exit(dialog, token, returnValue);
  }

  async #exit(dialog: HTMLDialogElement, token: number, returnValue: string | undefined): Promise<void> {
    await motionDone(dialog, this.#options.exitMotion);
    if (token !== this.#token) return;
    // The native `close` event comes in a later task. Finish now, so the state is `closed` when this returns and a
    // `show()` in between opens a new session; `#onClose` ignores the stale event of this one.
    if (dialog.open) {
      this.#synthesiseBeforeClose();
      dialog.close(returnValue);
    }
    this.#finish(dialog);
  }

  /**
   * The dialog closed (by `close()` after the exit motion, or by the browser or a `method="dialog"` form without
   * `cancel`): everything is put back, then `close` goes to the host and focus returns.
   */
  readonly #onClose = (): void => {
    const dialog = this.#dialog;
    // A `close` event that was queued by an earlier session arrives after `show()` opened the dialog again: not this one.
    if (dialog && !dialog.open) this.#finish(dialog);
  };

  #finish(dialog: HTMLDialogElement): void {
    if (this.#state === 'closed') return;
    const opener = this.#opener;
    this.#returnValue = dialog.returnValue;
    // Without native toggle events: a close that the browser made (Esc, a form) was not announced before it.
    this.#synthesiseBeforeClose();
    // A dialog that was opened inside this one and is still open (one that is not modal can be, a form of this one closed
    // it): it would be left in a closed dialog.
    this.#closeChildren();
    this.#cleanup();
    if (nativeDialogToggle === false) this.#queueToggle('open', 'closed');
    this.#host.dispatchEvent(new Event('close'));
    this.#restoreFocus(dialog, opener);
    this.#settle(true);
  }

  /** Closes the dialogs that were opened inside this one, top down, without asking. */
  #closeChildren(): void {
    for (const modal of modalsAbove(this.#managed)) void modal.close();
  }

  /** Lets go of everything the open modal holds. No events. */
  #cleanup(): void {
    const dialog = this.#dialog;
    this.#token++;
    this.#state = 'closed';
    this.#restoreHeld?.();
    this.#stopWaiting?.();
    this.#stopWaiting = null;
    this.#swapping = false;
    this.#owedOpenToggle = false;
    cancelAnimationFrame(this.#swapFrame);
    clearTimeout(this.#swapTimer);
    document.removeEventListener('keydown', this.#onKeydown);
    this.#observer?.disconnect();
    this.#observer = null;
    this.#takeOver = false;
    this.#opener = null;
    this.#pressedBackdrop = false;
    this.#releaseScroll?.();
    this.#releaseScroll = null;
    this.#letGoOfPage();
    this.#pointerTarget?.removeEventListener('pointerdown', this.#onPointerDown as EventListener);
    this.#pointerTarget?.removeEventListener('pointerup', this.#onPointerUp as EventListener);
    this.#pointerTarget = null;
    unregisterModal(this.#managed);
    if (dialog) {
      dialog.removeEventListener('keydown', this.#onDialogKeydown);
      if (this.#emulated) this.#dropPopover(dialog);
      dialog.removeEventListener('cancel', this.#onCancel);
      dialog.removeEventListener('close', this.#onClose);
      dialog.removeAttribute(CLOSING_ATTRIBUTE);
      dialog.removeAttribute('data-glass-modal');
      dialog.removeAttribute('aria-modal');
    }
    this.#dialog = null;
    this.#modal = true;
    this.#wantModal = true;
    this.#emulated = false;
    this.#modeless = false;
  }

  /**
   * Native focus return needs the opener to be there and focusable. When focus is still in the dialog or on the body,
   * the opener gets it, else `returnFocus()`, else the browser keeps its choice. Focus that moved elsewhere stays.
   */
  #restoreFocus(dialog: HTMLDialogElement, opener: Element | null): void {
    const active = deepActiveElement();
    if (active && !flatContains(dialog, active)) return;
    for (const target of [opener, this.#options.returnFocus?.()]) {
      if (!(target instanceof HTMLElement) || !target.isConnected) continue;
      target.focus();
      if (deepActiveElement() === target) return;
    }
    // Nowhere to go. Firefox can leave focus on an element of the closed dialog for a moment: let it go.
    const stale = deepActiveElement();
    if (stale instanceof HTMLElement && flatContains(dialog, stale)) stale.blur();
  }

  /**
   * A close request reached the dialog: from `requestClose()`, from Esc, from `closedby="any"`, or from the browser's
   * Back. The host sees `cancel` first. When it prevents it the dialog stays open. Otherwise the browser's own close
   * is stopped and the exit motion runs, then `close()`.
   */
  readonly #onCancel = (event: Event): void => {
    const attempt = this.#attempt;
    // `closedby="none"` where the attribute is not supported: only the code may close.
    if (attempt === null && this.#closedBy === 'none') {
      event.preventDefault();
      this.#takeOver = true;
      return;
    }
    event.preventDefault();
    if (attempt === null) this.#holdNative();
    // The exit motion runs already.
    if (this.#state !== 'open') return;
    const forwarded = new Event('cancel', { cancelable: true });
    this.#host.dispatchEvent(forwarded);
    if (forwarded.defaultPrevented) {
      if (attempt) attempt.refused = true;
      else this.#takeOver = true;
      return;
    }
    this.#beginClose(attempt?.value);
  };

  /**
   * Only where the browser has no `closedby`, and only after a close request of the browser was refused: the third
   * Esc would close the dialog without a cancelable `cancel`, so from then on the controller takes Esc and asks
   * `requestClose()`, which fires a cancelable `cancel` each time. Everywhere else Esc is not read at all (see
   * {@link #holdNative}). Only a modal with no modal above it acts. Left to the browser: an Esc that something already handled
   * (`defaultPrevented`, like a combobox), an Esc during IME composition (Safari reports `keyCode` 229 after
   * `compositionend`), an Esc that belongs to a popover that is above, and an Esc of an open `base-select` picker
   * (its keydown reaches the document, with focus on one of its options).
   */
  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (!this.#takeOver || event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const dialog = this.#dialog;
    // Only a modal with no modal above it: a dialog that is not modal reads Esc on itself (see #onDialogKeydown).
    if (!dialog || !this.#modal || blockedAbove(this.#managed) || hasOpenPopover(dialog) || hasOpenPicker()) return;
    event.preventDefault();
    if (this.#closedBy !== 'none') void this.requestClose();
  };

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#pressedBackdrop = event.button === 0 && onBackdrop(this.#dialog, event, this.#emulated);
  };

  readonly #onPointerUp = (event: PointerEvent): void => {
    const pressed = this.#pressedBackdrop;
    this.#pressedBackdrop = false;
    // With `closedby` the browser light-dismisses, unless a dialog that is not modal was opened over this one (it is the
    // last opened dialog, and its `closedby` is `none`).
    if (this.#nativeClosedBy && modalsOver(this.#managed).length === 0) return;
    // A press on a dialog drawn over this one is not a press on the backdrop, also when that dialog is out of reach (a panel): the
    // press then lands on the page behind it, so the box decides.
    const onOther = modalsOver(this.#managed).some(({ dialog }) => {
      const box = dialog.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    });
    if (this.#modal && pressed && !onOther && event.button === 0 && onBackdrop(this.#dialog, event, this.#emulated) && !blockedAbove(this.#managed)) void this.requestClose();
  };

  /**
   * Chromium 160 crash workaround of the popover layer, kept here for the same reason (a sheet popover can sit
   * inside a modal): a second toggle before the next frame has no transition (`data-glass-instant`). A state that
   * was never rendered has no motion to show. The first toggle in a frame keeps its motion.
   */
  #instantIfUnpainted(dialog: HTMLDialogElement): void {
    if (this.#frame !== 0) {
      dialog.setAttribute(INSTANT_ATTRIBUTE, '');
      return;
    }
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      dialog.removeAttribute(INSTANT_ATTRIBUTE);
    });
  }
}

/** The element that has focus, looking through shadow roots. `null` for the body. */
function deepActiveElement(): Element | null {
  let element: Element | null = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return element === document.body ? null : element;
}

/** The children of an element in the flat tree: the nodes of a slot, the shadow root of a host, else the children. */
function flatChildren(element: Element): Element[] {
  if (element instanceof HTMLSlotElement) {
    const assigned = element.assignedElements();
    return assigned.length > 0 ? assigned : Array.from(element.children);
  }
  return Array.from(element.shadowRoot?.children ?? element.children);
}

/** Looks in the flat tree, in tree order, below `root`, for the first element that the test accepts. */
function findFlat(root: Element, test: (element: Element) => boolean): Element | null {
  for (const child of flatChildren(root)) {
    if (test(child)) return child;
    const found = findFlat(child, test);
    if (found) return found;
  }
  return null;
}

/**
 * Whether a popover that takes Esc is open above the dialog: an `auto` or `hint` popover that is open in the document
 * (inside the dialog, or opened elsewhere after `showModal()`, which closed the others) and does not contain the
 * dialog. A `manual` popover has no Esc, so it does not count.
 */
function hasOpenPopover(dialog: HTMLDialogElement): boolean {
  return (
    findFlat(document.documentElement, (element) => {
      if (!element.matches(':popover-open')) return false;
      const mode = element.getAttribute('popover')?.toLowerCase();
      return (mode === '' || mode === 'auto' || mode === 'hint') && !flatContains(element, dialog);
    }) !== null
  );
}

/**
 * Whether the focused control is a `select` whose picker is open (`base-select`): Esc belongs to the picker. With the
 * picker open focus is on one of its options, so the `select` is the closest one.
 */
function hasOpenPicker(): boolean {
  const select = deepActiveElement()?.closest('select');
  if (!select) return false;
  try {
    return select.matches(':open');
  } catch {
    // No `:open` selector in this browser: no picker that could be open.
    return false;
  }
}

/**
 * The browser picks the autofocus element natively, but Firefox and WebKit miss one inside slotted content or a
 * nested shadow root and take the first focusable element. So after `showModal()` the first `autofocus` element
 * in the flat tree gets focus when it does not have it already.
 */
function focusAutofocus(dialog: HTMLDialogElement): void {
  const target = findFlat(dialog, (element) => element.hasAttribute('autofocus') && !element.hasAttribute('disabled') && !element.hasAttribute('inert'));
  if (target instanceof HTMLElement && deepActiveElement() !== target) target.focus();
}

/**
 * Whether a pointer event is on the backdrop: on the dialog element, outside its box. A switchable dialog has no backdrop
 * that takes the pointer (the page behind it is inert, so the press lands on the document): it is anywhere outside the dialog.
 */
function onBackdrop(dialog: HTMLDialogElement | null, event: PointerEvent, switchable: boolean): boolean {
  if (!dialog) return false;
  if (switchable) return !event.composedPath().includes(dialog);
  if (event.target !== dialog) return false;
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

/**
 * Resolves when the transitions of the dialog and its backdrop are done and the `exitMotion` of the component (if any)
 * has settled, or after {@link EXIT_TIMEOUT_MS}. Only transitions of the dialog itself count: an animation that never
 * ends inside it (a spinner) must not hold it open.
 */
async function motionDone(dialog: HTMLDialogElement, exitMotion?: () => Promise<unknown>): Promise<void> {
  // `getAnimations()` updates the style, so the transitions that `data-closing` started are listed.
  const running: Array<Promise<unknown>> = dialog
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSTransition && (animation.effect as KeyframeEffect | null)?.target === dialog)
    .map((animation) => animation.finished);
  if (exitMotion) {
    try {
      running.push(Promise.resolve(exitMotion()));
    } catch {
      // A component that throws has no motion to wait for.
    }
  }
  if (running.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(running),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, EXIT_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
}

/**
 * Styles of a modal dialog. Add them to the component `static styles`.
 *
 * - Enter and exit: the dialog and its backdrop fade with the G7 fade tokens. Exit runs while `data-closing` is
 *   set, then the controller closes the dialog. That is the same in every browser and needs no `overlay` or
 *   `display` transition. Components add movement (a slide or a scale) on top; Reduce Motion (D: Q12) keeps the fade.
 *   `motion="none"` has no transition. The controller writes the resolved `motion` setting to `data-glass-motion` on
 *   each open; `auto` follows `prefers-reduced-motion`, so a component that adds movement turns it off there.
 * - Scroll: the dialog and the backdrop contain overscroll. The page root is locked by the controller.
 * - A second toggle before the next frame has no transition (`data-glass-instant`).
 *
 * The dialog has no surface of its own: size, position and material belong to the component that uses it.
 */
export const modalStyles = css`
  dialog {
    overscroll-behavior: contain;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  dialog:is(:modal, [data-glass-modal]) {
    opacity: 1;
  }
  @starting-style {
    dialog:is(:modal, [data-glass-modal]) {
      opacity: 0;
    }
  }
  dialog[data-closing] {
    opacity: 0;
  }

  dialog::backdrop {
    background: var(--glass-modal-scrim, var(--glass-color-scrim));
    overflow: hidden;
    overscroll-behavior: contain;
    opacity: 0;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  dialog:is(:modal, [data-glass-modal])::backdrop {
    opacity: 1;
  }
  @starting-style {
    dialog:is(:modal, [data-glass-modal])::backdrop {
      opacity: 0;
    }
  }
  dialog[data-closing]::backdrop {
    opacity: 0;
  }

  /* motion="none", and a toggle before the next frame (see ModalController): no transition. Last, so it wins. */
  dialog[data-glass-motion='none'],
  dialog[data-glass-motion='none']::backdrop,
  dialog[data-glass-instant],
  dialog[data-glass-instant]::backdrop {
    transition: none;
  }
`;
