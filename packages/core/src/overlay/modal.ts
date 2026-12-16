/**
 * Modal layer on the native `<dialog>` and `showModal()` (G15b, D: P6, G15b-a, G15b-b, G15b-c).
 *
 * The platform does the work: the top layer, a background that is out of reach (no focus, no click, out of the
 * accessibility tree, so no `inert` attribute is needed), the initial focus, Tab, and returning focus on close. This
 * file adds what it does not do reliably:
 *
 * - A `cancel` guard that holds. Chromium closes a dialog without `cancel` when Esc is pressed twice after a guard
 *   refused. The controller takes Esc itself and asks `requestClose()`, so every Esc fires a cancelable `cancel`.
 *   Android Back cannot be intercepted (D: G15b-b): save a draft on `close`.
 * - `cancel` and `close` on the host. Native ones do not bubble and stop at the shadow root, so the controller
 *   dispatches plain `Event`s of the same shape on the host (not bubbling, not composed). `preventDefault()` on the
 *   host event keeps the modal open. There is no `glass-` event.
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
import { flatContains, modalsAbove, modalsToClose, registerModal, topModal, unregisterModal, type ManagedModal } from './modal-manager';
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
}

/** Attribute that is set while the exit motion runs. */
const CLOSING_ATTRIBUTE = 'data-closing';

/** Attribute that carries the resolved `motion` setting (`auto`, `full`, `reduced` or `none`) to the style. It is set on each open. */
const MOTION_ATTRIBUTE = 'data-glass-motion';

/** Attribute that is set on a second toggle before the next frame, so that toggle has no transition. */
const INSTANT_ATTRIBUTE = 'data-glass-instant';

/** The longest the exit motion is waited for, in milliseconds. */
const EXIT_TIMEOUT_MS = 2000;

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
  #waiters: Array<(closed: boolean) => void> = [];
  /** `requestAnimationFrame` id while a toggle in this frame is not rendered yet, else 0. */
  #frame = 0;
  /** A pointer press on the backdrop started (the fallback of `closedby="any"`). */
  #pressedBackdrop = false;
  #returnValue = '';
  readonly #managed: ManagedModal;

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
      requestClose: () => controller.requestClose(),
      close: () => controller.close(),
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
    if (this.#state === 'closed') return;
    // Modals above this one would be left open and unreachable: close them (top down) before letting go.
    for (const modal of modalsAbove(this.#managed)) void modal.close();
    this.#cleanup();
    this.#settle(true);
  }

  /** Whether the modal is open (false while the exit motion runs). */
  get open(): boolean {
    return this.#state === 'open';
  }

  /** The value the last close came with. It is cleared when the modal opens again. */
  get returnValue(): string {
    return this.#returnValue;
  }

  /**
   * Opens the modal. First the stack rule (D: G15b-a): a modal opened from outside the open one closes it through its
   * guard, and when the guard refuses this resolves `false` and nothing changes. Resolves `true` when it is open.
   * Without another modal open it opens in the same task.
   */
  async show(): Promise<boolean> {
    if (this.#state === 'open') return true;
    const dialog = this.#options.dialog();
    if (!dialog || !this.#host.isConnected) return false;
    if (this.#state === 'closing') {
      // Open again while the exit motion runs: take the motion back.
      this.#token++;
      dialog.removeAttribute(CLOSING_ATTRIBUTE);
      this.#state = 'open';
      this.#settle(false);
      return true;
    }
    const opener = deepActiveElement();
    for (const modal of modalsToClose(this.#host, opener)) {
      if (!(await modal.requestClose())) return false;
    }
    // Things can change while waiting for the guards.
    if (this.#state !== ('closed' as string)) return this.open;
    if (!this.#host.isConnected || this.#options.dialog() !== dialog) return false;
    this.#open(dialog, opener);
    return true;
  }

  /**
   * Asks the modal to close. The `cancel` guard runs (the host can call `preventDefault()`). Resolves `true` when
   * the modal closed, `false` when the guard kept it open. A closed modal resolves `true`.
   */
  requestClose(returnValue?: string): Promise<boolean> {
    if (this.#state === 'closed') return Promise.resolve(true);
    if (this.#state === 'closing') return this.#whenClosed();
    const above = modalsAbove(this.#managed);
    if (above.length > 0) return this.#requestCloseAbove(above, returnValue);
    const dialog = this.#dialog!;
    const attempt: Attempt = { value: returnValue, refused: false };
    this.#attempt = attempt;
    try {
      if (typeof dialog.requestClose === 'function') dialog.requestClose(returnValue);
      else dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    } finally {
      this.#attempt = null;
    }
    if (attempt.refused) return Promise.resolve(false);
    // A close the guard allowed has started the exit motion (or finished it) by now.
    return (this.#state as string) === 'closed' ? Promise.resolve(true) : this.#whenClosed();
  }

  /** Closes the modal without asking: no `cancel`. The exit motion runs, then `close` fires on the host. */
  async close(returnValue?: string): Promise<void> {
    if (this.#state === 'closed') return;
    // Modals stacked above this one go first, top down, without asking: a lower modal never closes under an open one.
    for (const modal of modalsAbove(this.#managed)) await modal.close();
    if (this.#state === 'open') this.#beginClose(returnValue);
    if ((this.#state as string) === 'closed') return;
    await this.#whenClosed();
  }

  /** Asks the modals above this one top down, and stops at the first refusal. */
  async #requestCloseAbove(above: ManagedModal[], returnValue: string | undefined): Promise<boolean> {
    for (const modal of above) {
      if (!(await modal.requestClose())) return false;
    }
    return this.requestClose(returnValue);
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

  #open(dialog: HTMLDialogElement, opener: Element | null): void {
    // A dialog that was open when its host was removed keeps `open` but is not modal: `showModal()` would throw.
    if (dialog.hasAttribute('open') && !dialog.matches(':modal')) dialog.removeAttribute('open');
    this.#instantIfUnpainted(dialog);
    dialog.setAttribute(MOTION_ATTRIBUTE, resolveSetting(this.#host, 'motion'));
    dialog.removeAttribute(CLOSING_ATTRIBUTE);
    this.#closedBy = this.#options.closedBy ?? 'closerequest';
    // The previous value goes now, not when the modal closed, so the host can read it after `close`.
    dialog.returnValue = '';
    this.#returnValue = '';
    dialog.showModal();
    this.#dialog = dialog;
    this.#opener = opener;
    this.#state = 'open';
    // Probed here, not at import (D: Q24). Chrome 134, Firefox 141 and Safari 27 have it, Safari 26.2 does not.
    const nativeClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    if (nativeClosedBy) dialog.setAttribute('closedby', this.#closedBy);
    dialog.addEventListener('cancel', this.#onCancel);
    dialog.addEventListener('close', this.#onClose);
    document.addEventListener('keydown', this.#onKeydown);
    // Without the `closedby` attribute, `any` needs the pointer fallback.
    if (!nativeClosedBy && this.#closedBy === 'any') {
      dialog.addEventListener('pointerdown', this.#onPointerDown);
      dialog.addEventListener('pointerup', this.#onPointerUp);
    }
    if (this.#options.scrollLock !== false) this.#releaseScroll = lockScroll();
    registerModal(this.#managed);
    focusAutofocus(dialog);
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
    await motionDone(dialog);
    if (token !== this.#token) return;
    // The native `close` event comes in a later task. Finish now, so the state is `closed` when this returns and a
    // `show()` in between opens a new session; `#onClose` ignores the stale event of this one.
    if (dialog.open) dialog.close(returnValue);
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
    this.#cleanup();
    this.#host.dispatchEvent(new Event('close'));
    this.#restoreFocus(dialog, opener);
    this.#settle(true);
  }

  /** Lets go of everything the open modal holds. No events. */
  #cleanup(): void {
    const dialog = this.#dialog;
    this.#token++;
    this.#state = 'closed';
    document.removeEventListener('keydown', this.#onKeydown);
    this.#opener = null;
    this.#pressedBackdrop = false;
    this.#releaseScroll?.();
    this.#releaseScroll = null;
    unregisterModal(this.#managed);
    if (dialog) {
      dialog.removeEventListener('cancel', this.#onCancel);
      dialog.removeEventListener('close', this.#onClose);
      dialog.removeEventListener('pointerdown', this.#onPointerDown);
      dialog.removeEventListener('pointerup', this.#onPointerUp);
      dialog.removeAttribute(CLOSING_ATTRIBUTE);
    }
    this.#dialog = null;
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
   * A close request reached the dialog: from `requestClose()`, from Esc (through the keydown handler), from
   * `closedby="any"`, or from the browser's Back. The host sees `cancel` first. When it prevents it the dialog stays
   * open. Otherwise the browser's own close is stopped and the exit motion runs, then `close()`.
   */
  readonly #onCancel = (event: Event): void => {
    const attempt = this.#attempt;
    // `closedby="none"` where the attribute is not supported: only the code may close.
    if (attempt === null && this.#closedBy === 'none') {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    // The exit motion runs already.
    if (this.#state !== 'open') return;
    const forwarded = new Event('cancel', { cancelable: true });
    this.#host.dispatchEvent(forwarded);
    if (forwarded.defaultPrevented) {
      if (attempt) attempt.refused = true;
      return;
    }
    this.#beginClose(attempt?.value);
  };

  /**
   * Esc, listened to on the document (focus can be on the body, for example when the focused button removed itself).
   * Chromium closes a dialog without `cancel` when Esc comes twice after a refusal, so the controller takes Esc and
   * asks `requestClose()`, which fires a cancelable `cancel` each time. Only the top modal acts. Left to the browser:
   * an Esc that something already handled (`defaultPrevented`, like a combobox), an Esc during IME composition
   * (Safari reports `keyCode` 229 after `compositionend`), and an Esc that belongs to a popover that is above.
   */
  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const dialog = this.#dialog;
    if (!dialog || topModal() !== this.#managed || hasOpenPopover(dialog)) return;
    event.preventDefault();
    if (this.#closedBy !== 'none') void this.requestClose();
  };

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#pressedBackdrop = event.button === 0 && onBackdrop(this.#dialog, event);
  };

  readonly #onPointerUp = (event: PointerEvent): void => {
    const pressed = this.#pressedBackdrop;
    this.#pressedBackdrop = false;
    if (pressed && event.button === 0 && onBackdrop(this.#dialog, event)) void this.requestClose();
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
 * The browser picks the autofocus element natively, but Firefox and WebKit miss one inside slotted content or a
 * nested shadow root and take the first focusable element. So after `showModal()` the first `autofocus` element
 * in the flat tree gets focus when it does not have it already.
 */
function focusAutofocus(dialog: HTMLDialogElement): void {
  const target = findFlat(dialog, (element) => element.hasAttribute('autofocus') && !element.hasAttribute('disabled') && !element.hasAttribute('inert'));
  if (target instanceof HTMLElement && deepActiveElement() !== target) target.focus();
}

/** Whether a pointer event is on the backdrop: on the dialog element, outside its box. */
function onBackdrop(dialog: HTMLDialogElement | null, event: PointerEvent): boolean {
  if (!dialog || event.target !== dialog) return false;
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

/**
 * Resolves when the transitions of the dialog and its backdrop are done, or after {@link EXIT_TIMEOUT_MS}. Only
 * transitions of the dialog itself count: an animation that never ends inside it (a spinner) must not hold it open.
 */
async function motionDone(dialog: HTMLDialogElement): Promise<void> {
  // `getAnimations()` updates the style, so the transitions that `data-closing` started are listed.
  const running = dialog
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSTransition && (animation.effect as KeyframeEffect | null)?.target === dialog);
  if (running.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(running.map((animation) => animation.finished)),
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
  dialog:modal {
    opacity: 1;
  }
  @starting-style {
    dialog:modal {
      opacity: 0;
    }
  }
  dialog[data-closing] {
    opacity: 0;
  }

  dialog::backdrop {
    /* glass-allow-value: a scrim is black in light and dark mode, there is no token for it yet */
    background: var(--glass-modal-scrim, rgb(0 0 0 / 0.3));
    overflow: hidden;
    overscroll-behavior: contain;
    opacity: 0;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  dialog:modal::backdrop {
    opacity: 1;
  }
  @starting-style {
    dialog:modal::backdrop {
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
