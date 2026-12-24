import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassLabelController } from '../a11y/label';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { CommandController } from '../interaction/invoker';
import type { MotionMap } from '../motion/motion-map';
import { ModalController, modalStyles, type GlassModalClosedBy } from '../overlay/modal';

const CLOSED_BY_VALUES: readonly GlassModalClosedBy[] = ['any', 'closerequest', 'none'];

/** The controls of the content that can take the initial focus. */
const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';

/**
 * Base class of every `<dialog>` tag (B5): the sheet now, the form sheet, the cover, the alert and the action sheet later.
 *
 * It is abstract and has no tag. It renders one native `<dialog part="dialog">` in the shadow root and opens it as a
 * modal through {@link ModalController} (the top layer, a background that is out of reach, focus trap and return, the
 * page scroll lock, one modal on top). It has no detents, no grabber, no glass and no layout: the subclass brings
 * those (`renderDialog()` for the content, `static styles` for the look).
 *
 * - `open` is the state, like the native attribute: `true` opens the modal, `false` closes it without asking (`close()`).
 *   It is `false` from the moment the exit motion starts. An `open` attribute in markup opens the dialog when the
 *   element connects. Set before the element is defined, before it renders, or in the same task as `show()`: all work.
 * - `show()` opens, `close()` closes without asking, `requestClose()` asks first: the host gets a cancelable `cancel`
 *   and a listener that calls `preventDefault()` keeps the dialog open (a guard for unsaved changes).
 * - `closedby` says who may close it besides the code: `any` (Esc and a click on the backdrop), `closerequest` (Esc and
 *   Back) or `none`. Default `closerequest`, the browser default.
 * - `beforetoggle` and `toggle` (`ToggleEvent`) reach the host, so a listener on the tag sees them (the native ones stop
 *   at the shadow root). `beforetoggle` of an open is cancelable: `preventDefault()` keeps the dialog closed and
 *   `show()` resolves `false`.
 * - `commandfor` buttons: `<button commandfor="id" command="--show">`. The browser sends the built-in names
 *   (`show-modal`, `close`, `request-close`) only to a native `<dialog>`, in none of the three engines to a custom element,
 *   so the tag takes the custom names `--show`, `--show-modal`, `--close` and `--request-close`. A `--close` button
 *   passes its `value` as the return value.
 * - The accessible name comes from the host: `aria-label`, `aria-labelledby` and `aria-describedby` are wired onto the
 *   `<dialog>`. A dialog without a name warns in development when it opens. The base has no title slot. A subclass that
 *   renders its own title and message names the dialog with them (`dialogLabelElements()`, `dialogDescriptionElements()`);
 *   host `aria-labelledby` and `aria-label` (and `aria-describedby`) still win. `dialogRole` makes it an `alertdialog`.
 *
 * A subclass overrides the protected hooks `renderDialog()`, `exitMotion()`, `didOpen()` and `didClose()`, and reaches the
 * layer as `modalLayer`. Add the styles of the base to the own ones: `static styles = [GlassDialogBase.styles, ownStyles]`.
 *
 * @cssstate open - The dialog is open (false from the start of the exit motion).
 *
 * @csspart dialog - The native `<dialog>`.
 *
 * @attr {boolean} open - The dialog is open. Setting it opens (`show()`) or closes without asking (`close()`).
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the dialog besides the code. Default `closerequest`.
 * @attr {string} aria-label - The accessible name of the dialog.
 * @attr {string} aria-labelledby - Id of the element that names the dialog.
 * @attr {string} aria-describedby - Id of the element that describes the dialog.
 *
 * @fires cancel - A close request (Esc, a click on the backdrop with `closedby="any"`, `requestClose()`). Cancelable: `preventDefault()` keeps the dialog open. Native event, dispatched again on the host.
 * @fires close - The dialog closed. Native event, dispatched again on the host. `returnValue` holds the value.
 * @fires beforetoggle - Right before the dialog opens or closes. `ToggleEvent`, cancelable for an open. Native event, dispatched again on the host.
 * @fires toggle - After the dialog opened or closed. `ToggleEvent`. Native event, dispatched again on the host.
 */
export abstract class GlassDialogBase extends GlassElement {
  /** Fade of the dialog and its backdrop on enter and exit, with the same tokens as the layer. A subclass replaces the map with its own motion. */
  static motion: MotionMap = {
    enter: { token: 'fade' },
    exit: { token: 'fade' },
  };

  static override styles: CSSResultGroup = [
    modalStyles,
    css`
      :host {
        display: contents;
      }
      :host([hidden]) {
        display: none;
      }
      dialog {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        max-inline-size: none;
        max-block-size: none;
      }
    `,
  ];

  /** The dialog is open. `false` from the start of the exit motion. */
  @property({ type: Boolean, reflect: true })
  accessor open = false;

  /** Who may close the dialog besides the code: `any`, `closerequest` (default) or `none`. Mirrors the native `closedby`. */
  @property({ attribute: 'closedby' })
  accessor closedBy: GlassModalClosedBy = 'closerequest';

  /** The modal layer. A subclass reads it, and does not call `show()`, `close()` and `requestClose()` on it: it would skip the state of the tag. */
  protected readonly modalLayer: ModalController;

  #returnValue = '';
  /** Whether `didOpen()` has run for the current session (`false` again when the exit starts). */
  #opened = false;
  /**
   * `didOpen()` ran and `didClose()` did not yet: the subclass holds listeners and trackers. Unlike `#opened` it stays `true`
   * through the exit motion, so an element that is removed during it still lets go (the layer releases it without a `close`).
   */
  #holding = false;
  #warnedName = false;
  /** Counts the calls of `show()`, `close()` and `requestClose()`: a call that waits and was overtaken does nothing more. */
  #intent = 0;
  /** What the latest call came to: whether the dialog is open. What an overtaken `show()` resolves with. */
  #latest: Promise<boolean> = Promise.resolve(false);

  constructor() {
    super();
    const host = this;
    this.modalLayer = new ModalController(this, {
      dialog: () => (this.renderRoot as ParentNode | undefined)?.querySelector('dialog'),
      // A getter: read when the dialog opens, so the attribute and the property both count.
      get closedBy(): GlassModalClosedBy {
        return CLOSED_BY_VALUES.includes(host.closedBy) ? host.closedBy : 'closerequest';
      },
      exitMotion: () => this.#exitMotion(),
      switchable: () => this.isSwitchable(),
      modeless: () => this.isModeless(),
      modalChanged: () => this.didChangeModal(),
    });
    // A `returnValue` set before `define()` is an own property that hides the accessor: move it into our state.
    if (Object.hasOwn(this, 'returnValue')) {
      const early = (this as { returnValue?: unknown }).returnValue;
      delete (this as { returnValue?: unknown }).returnValue;
      this.#returnValue = String(early ?? '');
    }
    // Names the dialog from `aria-label`, `aria-labelledby` and `aria-describedby` of the host (G14), else from the own
    // sources of the subclass (a title it renders).
    new GlassLabelController(this, () => (this.renderRoot as ParentNode | undefined)?.querySelector('dialog'), {
      fallbackLabel: () => this.dialogLabelElements(),
      fallbackDescription: () => this.dialogDescriptionElements(),
    });
    // The browser sends the built-in command names only to a native dialog, so the custom names are the way in.
    new CommandController(this, {
      commands: {
        '--show': () => void this.show(),
        '--show-modal': () => void this.show(),
        '--close': (event) => void this.close(commandValue(event)),
        '--request-close': (event) => void this.requestClose(commandValue(event)),
      },
    });
    // Capture: before a listener that was there when the element upgraded (React adds `onClose` first), so it reads the new `returnValue`.
    this.addEventListener('close', this.#onClose, { capture: true });
  }

  /** The value the last close came with, like the native `returnValue`. Cleared when the dialog opens. Setting it before a `close()` without a value keeps it. */
  get returnValue(): string {
    return this.#returnValue;
  }

  set returnValue(value: string) {
    this.#returnValue = String(value ?? '');
    const dialog = this.#dialog;
    if (dialog) dialog.returnValue = this.#returnValue;
  }

  get #dialog(): HTMLDialogElement | null {
    return ((this.renderRoot as ParentNode | undefined)?.querySelector('dialog') as HTMLDialogElement | null | undefined) ?? null;
  }

  /**
   * Opens the dialog as a modal. Works before the first render and in the same task as the element's creation: it waits for
   * the render. Resolves `true` when the dialog is open, `false` when something refused it (the `beforetoggle` of the host
   * was prevented, an open modal refused to close first, or the element is not connected).
   */
  show(): Promise<boolean> {
    const intent = ++this.#intent;
    return this.#track(this.#show(intent));
  }

  async #show(intent: number): Promise<boolean> {
    await this.updateComplete;
    // A later `show()`, `close()` or `requestClose()` in the same task decides (the render took a microtask).
    if (intent !== this.#intent) return this.#latest;
    if (!this.isConnected) return false;
    this.#warnUnnamed();
    const opened = await this.modalLayer.show();
    // Another call may have decided meanwhile: the state of the layer is the truth.
    this.#sync(opened && this.modalLayer.open);
    return opened;
  }

  /**
   * Closes the dialog without asking: no `cancel`. The exit motion runs, then `close` fires. Resolves `true` when the
   * dialog is closed, `false` when it was opened again meanwhile.
   *
   * @param returnValue - Becomes `returnValue`.
   */
  close(returnValue?: string): Promise<boolean> {
    this.#intent++;
    const closed = this.modalLayer.close(returnValue).then(() => !this.modalLayer.open);
    this.#latest = closed.then((done) => !done);
    return closed;
  }

  /**
   * Asks the dialog to close. The host gets a cancelable `cancel` first; a listener that calls `preventDefault()` keeps it
   * open. Resolves `true` when the dialog closed (a closed dialog resolves `true`), `false` when the guard kept it open.
   *
   * @param returnValue - Becomes `returnValue`.
   */
  requestClose(returnValue?: string): Promise<boolean> {
    this.#intent++;
    const closed = this.modalLayer.requestClose(returnValue);
    this.#latest = closed.then(() => this.modalLayer.open);
    return closed;
  }

  /** Remembers the outcome of the latest `show()`, for the calls it overtakes. */
  #track(call: Promise<boolean>): Promise<boolean> {
    this.#latest = call;
    return call;
  }

  /** The content of the `<dialog>`. Default: the default slot. */
  protected renderDialog(): TemplateResult {
    return html`<slot></slot>`;
  }

  /**
   * The role of the `<dialog>`: `dialog` (the native one, default) or `alertdialog` (an alert, an action sheet that
   * asks to confirm). Read at every render, so a subclass may return either.
   */
  protected get dialogRole(): 'dialog' | 'alertdialog' {
    return 'dialog';
  }

  /**
   * Elements that name the dialog when the host has no `aria-labelledby` (that resolves) and no `aria-label`: a title the
   * subclass renders in its shadow root or takes from a slot. Read after every render. Default: none.
   */
  protected dialogLabelElements(): readonly Element[] {
    return [];
  }

  /** Elements that describe the dialog when the host has no `aria-describedby` (an alert's message). Read after every render. Default: none. */
  protected dialogDescriptionElements(): readonly Element[] {
    return [];
  }

  /**
   * Motion that the exit waits for besides the CSS transitions of the dialog (a spring, for example). Called once when
   * the exit starts, with `open` already `false`. Default: nothing.
   */
  protected exitMotion(): Promise<unknown> {
    return Promise.resolve();
  }

  /**
   * Read when the dialog opens: whether it can become non-modal while it is open (`modalLayer.setModal()`) without the
   * focus moving. Such a dialog is shown once, as a non-modal dialog in the top layer, and the modal layer does the rest of
   * what a modal does (the inert page, the scroll lock, Esc and light dismiss). Default: `false`, a native modal.
   */
  protected isSwitchable(): boolean {
    return false;
  }

  /**
   * Read when the dialog opens: whether it never blocks the page (a floating panel). It is in the top layer, the page stays usable
   * (not inert, no scroll lock, no scrim), a click on the page does not close it, and Esc closes it only while the focus is inside.
   * Default: `false`, a modal.
   */
  protected isModeless(): boolean {
    return false;
  }

  /** Called after an open dialog became modal or non-modal (`modalLayer.setModal()`, or the delayed switch back to modal that waited for a modal above). Default: nothing. */
  protected didChangeModal(): void {}

  /** Called when the dialog has opened, in the task of `show()` before the next paint (also when it was opened again during its exit). Default: nothing. */
  protected didOpen(): void {}

  /**
   * Called when the dialog has closed (after the `close` event), and when the element is removed while open or during its
   * exit motion (no event then). Release what `didOpen()` took (listeners, trackers, timers) here. Default: nothing.
   */
  protected didClose(): void {}

  /**
   * The focus of the content, also when it sits inside the shadow root of a control (the input of a `glass-text-field`): the
   * control as the content holds it and the element that has the focus (the same one without a shadow root). `null` when the
   * focus is not in the content.
   */
  #focusedContent(): { control: Element; focused: Element } | null {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    // Out of the shadow roots until it is a node of the tree of this element. The own shadow root (dialog, scroller) comes out
    // as this element itself, which is not content.
    let node: Node | null = active;
    while (node && node.getRootNode() !== this.getRootNode()) node = (node.getRootNode() as Partial<ShadowRoot>).host ?? null;
    return active && node && node !== this && this.contains(node) ? { control: node as Element, focused: active } : null;
  }

  /** @internal Scrolls the focused control of the content into view (the on-screen keyboard came up or changed). */
  protected revealFocusedContent(): void {
    const content = this.#focusedContent();
    // The whole control first (its frame reaches past the input inside), then the focused element, for a control that is taller than the room.
    content?.control.scrollIntoView({ block: 'nearest' });
    content?.focused.scrollIntoView({ block: 'nearest' });
  }

  /**
   * @internal The initial focus of a dialog that holds free content (Q15): a control of the content that already has the focus
   * (the `autofocus` one), else the first control of the content, else the dialog. Shadow roots count on both sides: the focus
   * may sit inside the shadow root of a control, and a control may only be focusable through `delegatesFocus`.
   */
  protected focusInitialContent(dialog: HTMLDialogElement, options?: FocusOptions): void {
    if (this.#focusedContent()) return;
    for (const element of this.querySelectorAll<HTMLElement>('*')) {
      if (!element.matches(FOCUSABLE) && !element.shadowRoot?.delegatesFocus) continue;
      if (element.matches(':disabled') || element.closest('[inert]')) continue;
      element.focus(options);
      // A hidden or empty control takes no focus: try the next one.
      if (element.matches(':focus-within')) return;
    }
    dialog.focus(options);
  }

  protected override render(): TemplateResult {
    // `tabindex="-1"`: a dialog with nothing focusable inside takes the focus itself, as the platform intends.
    const role = this.dialogRole;
    return html`<dialog part="dialog" tabindex="-1" role=${role === 'dialog' ? nothing : role}>${this.renderDialog()}</dialog>`;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('open', this.open);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!changed.has('open')) return;
    // The state is the property: `true` opens, `false` closes without asking. Nothing happens when the layer already agrees.
    if (this.open) {
      if (!this.modalLayer.open) void this.show();
    } else if (this.modalLayer.open) {
      void this.close();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The layer let go without events (like the browser): the state follows. Also during the exit motion, which `#opened`
    // does not cover: the exit is over for good, so nothing the open took may stay (listeners, trackers, states).
    if (this.#opened || this.#holding) {
      this.#opened = false;
      this.open = false;
      this.#release();
    }
  }

  /** `didClose()`, once per `didOpen()`. */
  #release(): void {
    this.#holding = false;
    this.didClose();
  }

  /** Brings `open`, `didOpen()` in line with what the layer says. */
  #sync(open: boolean): void {
    if (this.open !== open) this.open = open;
    if (open && !this.#opened) {
      this.#opened = true;
      this.#holding = true;
      this.#returnValue = '';
      this.didOpen();
    }
  }

  /** The exit starts: `open` is `false` from here, then the subclass motion runs. */
  #exitMotion(): Promise<unknown> {
    this.#opened = false;
    if (this.open) this.open = false;
    try {
      return this.exitMotion();
    } catch {
      return Promise.resolve();
    }
  }

  readonly #onClose = (event: Event): void => {
    if (event.target !== this) return;
    this.#returnValue = this.modalLayer.returnValue;
    // A close the browser made (a `<form method="dialog">`) did not go through the exit motion.
    this.#opened = false;
    if (this.open) this.open = false;
    this.#release();
  };

  /** A dialog without a name is read as "dialog" by a screen reader: say so once per element in development. */
  #warnUnnamed(): void {
    if (this.#warnedName) return;
    const labelledBy = this.getAttribute('aria-labelledby');
    const root = this.getRootNode() as Document | ShadowRoot;
    const named =
      (this.getAttribute('aria-label') ?? '').trim() !== '' ||
      (labelledBy ?? '').split(/\s+/).some((id) => id !== '' && root.getElementById?.(id) != null) ||
      this.dialogLabelElements().length > 0;
    if (named) return;
    this.#warnedName = true;
    devWarn(`<${this.localName}> has no accessible name. Set aria-label or aria-labelledby on it, so a screen reader can say what the dialog is.`);
  }
}

/** The `value` of the button that sent a command (the return value of `--close`), or `undefined`. */
function commandValue(event: Event): string | undefined {
  const source = (event as Event & { source?: Element | null }).source;
  const value = source instanceof HTMLButtonElement ? source.value : '';
  return value === '' ? undefined : value;
}
