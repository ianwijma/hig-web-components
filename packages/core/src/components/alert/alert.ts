import { html, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassDialogBase } from '../../bases/dialog-base';
import { devWarn } from '../../config/dev';
import { define } from '../../define';
import type { MotionMap } from '../../motion/motion-map';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { alertStyles } from './alert.styles';

/** How the buttons are laid out (`button-layout` attribute). */
export type GlassAlertButtonLayout = 'auto' | 'horizontal' | 'vertical';

const BUTTON_LAYOUTS: readonly GlassAlertButtonLayout[] = ['auto', 'horizontal', 'vertical'];

/** More buttons than this is a development warning (HIG: at most three). */
const MAX_BUTTONS = 3;

/** Room for the rounding of the layout: a label that is this much wider than its cell still counts as fitting (px). */
const FIT_TOLERANCE = 1;

/**
 * An alert (S12, C4-16): a small modal dialog that tells the user something important and asks for one choice. It is a native
 * `<dialog>` in the top layer (see {@link GlassDialogBase}: `open`, `show()`, `close()`, `requestClose()`, `closedby`, `returnValue`, and the
 * `cancel`, `close`, `beforetoggle` and `toggle` events on the host), shown in the middle of the window on a `glass-surface`. The helper
 * `alert()` builds one from a few options and returns a promise.
 *
 * - **Content.** `heading` and `message` are plain text attributes; the slots `heading` and `message` take rich text and win over the
 *   attributes. The slot `icon` is shown on macOS only (an iOS alert has no icon). The default slot holds the buttons: `glass-button` or a
 *   native `<button>`. The look is the kit's: iOS 300 wide with a 17 / 590 heading, 17 / 400 message and 48 high capsule buttons; macOS
 *   260 wide with a 13 / 700 heading, 11 / 400 message, a 64 icon and 28 high buttons. Text is centred.
 * - **Choosing.** A click on a button closes the alert with the button's `value` (the attribute, else its trimmed text) as `returnValue`.
 *   That close asks nothing (no `cancel`). A disabled or loading button, and a click that was prevented, choose nothing. Return presses
 *   the focused button, like in any dialog; the alert reads no keys of its own.
 * - **Esc.** The host gets a cancelable `cancel` first (a listener may keep the alert open). With an enabled `button-role="cancel"` button, a
 *   request that is not prevented closes the alert with that button's value. Without one, Esc, Android Back and `requestClose()` without a
 *   value do nothing: the alert stays open, fires no `close`, and the user must pick a button (Apple's way). Pressing Android Back again
 *   closes without asking (G15b-b). `close()`, `requestClose(value)` and a click on a button still close it. A click on the page behind does
 *   not close it (`closedby` defaults to `closerequest`, like Apple).
 * - **Focus.** When it opens, focus goes to a slotted `[autofocus]` element, else the `primary` button, else the `cancel` button, else
 *   the first enabled button that is not `destructive`, else the first enabled button, else the dialog (a destructive button never takes the
 *   focus first while another enabled button exists). It stays inside while the alert is open and returns to the opener afterwards.
 * - **Buttons.** `button-layout="auto"` (default) puts up to two buttons side by side when every label fits on one line in its half, and
 *   stacks them otherwise (three buttons always stack). `horizontal` and `vertical` force it. Side by side the `cancel` button leads and the
 *   others keep their order; stacked it is last (CSS `order`: the light DOM is never moved, so the Tab order is the document order). A
 *   `glass-button` without `variant` gets `variant="bordered"`, and without `type` gets `type="button"`. Buttons fill their cell.
 * - **Settings.** Platform, renderer, glass level, accent and motion are the settings of the alert (component, area, `configure()`); the
 *   glass body follows them. Slotted buttons belong to the page, not to the alert's shadow tree, so they follow their own settings: set the
 *   same attributes on them, or on a `glass-config` around the alert (the `alert()` helper does the first).
 * - **Motion.** The alert settles from a slightly larger scale while it fades in (`spring.snappy`); it fades out. Reduce Motion: fade only.
 *   `motion="none"` jumps.
 * - **Small windows.** The alert is never wider than the window minus a margin. Text (heading and message) that does not fit scrolls inside the alert
 *   (HIG advises against it, but nothing is cut off).
 * - **Names.** The dialog has the role `alertdialog`, is named by the heading and described by the message. `aria-label`,
 *   `aria-labelledby` and `aria-describedby` on the host win. Development builds warn about no heading, no button and more than three.
 *
 * @example
 * // <glass-alert id="a" heading="Delete the photo?" message="You can't undo this.">
 * //   <glass-button button-role="cancel">Cancel</glass-button>
 * //   <glass-button button-role="destructive">Delete</glass-button>
 * // </glass-alert>
 * // a.show(); a.addEventListener('close', () => console.log(a.returnValue));
 *
 * @tagname glass-alert
 *
 * @slot - The buttons: `glass-button` or `<button>`, at most three.
 * @slot heading - The heading as rich text. Wins over the `heading` attribute.
 * @slot message - The message as rich text. Wins over the `message` attribute.
 * @slot icon - The icon row of macOS, 64 by 64. Not shown on iOS.
 *
 * @csspart dialog - The native `<dialog>`.
 * @csspart surface - The `glass-surface` that is the body of the alert.
 * @csspart body - The padded box inside the surface.
 * @csspart icon - The icon row (macOS).
 * @csspart text - The box of the heading and the message. It scrolls when the alert is taller than the window.
 * @csspart heading - The heading.
 * @csspart message - The message.
 * @csspart buttons - The row (or column) of buttons.
 *
 * @cssstate stacked - The buttons are stacked (the layout is `vertical`, or `auto` and they do not fit side by side).
 *
 * @attr {string} heading - The heading, as text. Not `title`: that is a global HTML attribute.
 * @attr {string} message - The message, as text.
 * @attr {'auto' | 'horizontal' | 'vertical'} button-layout - How the buttons are laid out. Default `auto`.
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the alert besides a button. Default `closerequest`: Esc, not a click on the page.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the body (setting).
 * @attr {string} glass-level - See-through level of the body (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @cssprop [--glass-modal-scrim] - The colour of the dim behind the alert. Default the iOS alert dim, or `--glass-color-scrim` on macOS.
 */
export class GlassAlert extends GlassDialogBase {
  static tagName = 'glass-alert';

  /** @internal The elements the template uses and the buttons the `alert()` helper makes. `define(GlassAlert)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassButton];

  static override styles: CSSResultGroup = [GlassDialogBase.styles, alertStyles];

  /** The alert scales from a little larger and fades in (`spring.snappy`), and fades out. Reduce Motion drops the scale, `none` the fade. The CSS transitions of the dialog play it. */
  static override motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'fade' },
  };

  /** The heading, as text. */
  @property()
  accessor heading = '';

  /** The message, as text. */
  @property()
  accessor message = '';

  /** `auto` (side by side when at most two buttons fit on one line each), `horizontal` or `vertical`. */
  @property({ attribute: 'button-layout', reflect: true })
  accessor buttonLayout: GlassAlertButtonLayout = 'auto';

  #observer: ResizeObserver | undefined;
  #warned = { heading: false, none: false, many: false };

  constructor() {
    super();
    this.addEventListener('click', this.#onClick);
    this.addEventListener('cancel', this.#onCancel);
  }

  // Content

  /** The elements in the default slot: the buttons. */
  #buttons(): HTMLElement[] {
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>('slot:not([name])');
    return (slot?.assignedElements({ flatten: true }) ?? []).filter((element): element is HTMLElement => element instanceof HTMLElement);
  }

  /** Watches the slotted content: text that is put into an empty `<span slot="heading">` later makes no `slotchange`. */
  #mutations: MutationObserver | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#mutations ??= new MutationObserver(() => this.requestUpdate());
    this.#mutations.observe(this, { childList: true, subtree: true, characterData: true });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#mutations?.disconnect();
  }

  /** Whether a child with `slot="name"` holds something. A heading or message needs text or an element in it; an icon is any element. */
  #hasSlotted(name: 'heading' | 'message' | 'icon'): boolean {
    return [...this.children].some(
      (child) => child.getAttribute('slot') === name && (name === 'icon' || (child.textContent ?? '').trim() !== '' || child.children.length > 0),
    );
  }

  #hasHeading(): boolean {
    return this.heading.trim() !== '' || this.#hasSlotted('heading');
  }

  #hasMessage(): boolean {
    return this.message.trim() !== '' || this.#hasSlotted('message');
  }

  protected override renderDialog(): TemplateResult {
    const heading = this.#hasHeading();
    const message = this.#hasMessage();
    return html`<glass-surface part="surface" class="surface" radius="alert">
      <div class="body" part="body">
        <div class="icon" part="icon" ?hidden=${!this.#hasSlotted('icon')}><slot name="icon" @slotchange=${this.#onTextSlotChange}></slot></div>
        <div class="text" part="text" ?hidden=${!heading && !message}>
          <div class="heading" part="heading" ?hidden=${!heading}><slot name="heading" @slotchange=${this.#onTextSlotChange}>${this.heading}</slot></div>
          <div class="message" part="message" ?hidden=${!message}><slot name="message" @slotchange=${this.#onTextSlotChange}>${this.message}</slot></div>
        </div>
        <div class="buttons" part="buttons"><slot @slotchange=${this.#onButtonsChange}></slot></div>
      </div>
    </glass-surface>`;
  }

  protected override get dialogRole(): 'alertdialog' {
    return 'alertdialog';
  }

  protected override dialogLabelElements(): readonly Element[] {
    const heading = this.renderRoot?.querySelector('.heading');
    return heading && this.#hasHeading() ? [heading] : [];
  }

  protected override dialogDescriptionElements(): readonly Element[] {
    const message = this.renderRoot?.querySelector('.message');
    return message && this.#hasMessage() ? [message] : [];
  }

  /** Slotted text came or went: the empty parts hide, and the name and description are read again. */
  readonly #onTextSlotChange = (): void => {
    this.requestUpdate();
  };

  readonly #onButtonsChange = (): void => {
    this.#prepareButtons();
    this.#measure();
    if (this.modalLayer.open) this.#observe();
  };

  /**
   * Watches the row and every button (a label that changes or a font that loads moves the width the text needs), and measures again once
   * the buttons have rendered: they are custom elements that may still be empty when the alert opens.
   */
  #observe(): void {
    this.#observer ??= new ResizeObserver(() => this.#measure());
    this.#observer.disconnect();
    const buttons = this.#buttons();
    const row = this.renderRoot.querySelector('.buttons');
    if (row) this.#observer.observe(row);
    for (const button of buttons) this.#observer.observe(button);
    void Promise.all(buttons.map((button) => (button as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete)).then(() => {
      if (this.modalLayer.open) this.#measure();
    });
  }

  /** A `glass-button` without `variant` gets `bordered`. A `glass-button` or native `<button>` without `type` gets `button` (it must not submit a form around the alert). */
  #prepareButtons(): void {
    for (const button of this.#buttons()) {
      const glass = button.localName === 'glass-button';
      if (!glass && button.localName !== 'button') continue;
      if (glass && !button.hasAttribute('variant')) button.setAttribute('variant', 'bordered');
      if (!button.hasAttribute('type')) button.setAttribute('type', 'button');
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('buttonLayout') && !BUTTON_LAYOUTS.includes(this.buttonLayout)) {
      devWarn(`Invalid button-layout "${this.buttonLayout}" on <glass-alert>. It is "auto".`);
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('buttonLayout') || changed.has('heading') || changed.has('message')) this.#measure();
  }

  // Choosing

  /** A click on a button of the alert closes it with that button's value. The host listener runs last on the way up, so a button that prevented its click is seen. */
  readonly #onClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || !this.open) return;
    const path = event.composedPath();
    const button = this.#buttons().find((candidate) => path.includes(candidate));
    if (!button || isBlocked(button)) return;
    void this.close(valueOf(button));
  };

  /**
   * A close request (Esc, Back, `requestClose()` without a value) is a choice of the enabled cancel button. With none, it is refused
   * (Apple's way: the user must pick a button): the event is prevented, so the alert stays open and fires no `close`. This listener is
   * the first on the host, so app listeners see the event already prevented. With a cancel button the base closes after the host listeners
   * ran, so the value is set in a microtask: later listeners may still prevent the event, and then nothing is set.
   */
  readonly #onCancel = (event: Event): void => {
    if (event.target !== this) return;
    // A request that carried a value keeps it; only Esc and `requestClose()` without an argument fall back to the cancel button.
    if (this.#explicitValue) return;
    if (!this.#cancelButton()) {
      event.preventDefault();
      return;
    }
    queueMicrotask(() => {
      if (event.defaultPrevented) return;
      const cancel = this.#cancelButton();
      if (cancel) this.returnValue = valueOf(cancel);
    });
  };

  /** The enabled `button-role="cancel"` button, if any. */
  #cancelButton(): HTMLElement | undefined {
    return this.#buttons().find((button) => roleOf(button) === 'cancel' && !isBlocked(button));
  }

  // Open and close

  /** Whether a `requestClose(value)` with a value is running: its value is the choice, not the cancel button. */
  #explicitValue = false;

  override requestClose(returnValue?: string): Promise<boolean> {
    const explicit = returnValue !== undefined;
    if (explicit) {
      this.#explicitValue = true;
      this.#chosen = returnValue;
    }
    const closed = super.requestClose(returnValue);
    if (explicit) {
      void closed.finally(() => {
        this.#explicitValue = false;
      });
    }
    return closed;
  }

  override close(returnValue?: string): Promise<boolean> {
    if (returnValue !== undefined) this.#chosen = returnValue;
    return super.close(returnValue);
  }

  protected override didOpen(): void {
    this.#chosen = undefined;
    this.#prepareButtons();
    this.#warnContent();
    this.#measure();
    this.#observe();
    // A font that arrives later changes the width of the labels.
    document.fonts?.addEventListener('loadingdone', this.#onFonts);
    this.#focusInitial();
  }

  protected override didClose(): void {
    this.#observer?.disconnect();
    document.fonts?.removeEventListener('loadingdone', this.#onFonts);
    // Once per open, on a close and on a removal (no `close` event then): the `alert()` helper settles from here.
    const settle = settlers().get(this);
    settlers().delete(this);
    settle?.(this.#chosen ?? (this.returnValue !== '' ? this.returnValue : undefined));
  }

  /** The value a `close(value)` or `requestClose(value)` chose; the exit motion may still run, so `returnValue` is not set yet. */
  #chosen: string | undefined;

  readonly #onFonts = (): void => this.#measure();

  /** The autofocus element, else primary, else cancel, else the first enabled button that is not destructive, else the first enabled button, else the dialog. */
  #focusInitial(): void {
    const buttons = this.#buttons().filter((button) => !isBlocked(button));
    const target =
      this.querySelector<HTMLElement>('[autofocus]') ??
      buttons.find((button) => roleOf(button) === 'primary') ??
      buttons.find((button) => roleOf(button) === 'cancel') ??
      buttons.find((button) => roleOf(button) !== 'destructive') ??
      buttons[0] ??
      this.renderRoot.querySelector<HTMLElement>('dialog');
    target?.focus({ preventScroll: true });
  }

  #warnContent(): void {
    const count = this.#buttons().length;
    if (count === 0 && !this.#warned.none) {
      this.#warned.none = true;
      devWarn('<glass-alert> has no button. The user has no way to answer it except Esc. Put one or two buttons in it.');
    }
    if (count > MAX_BUTTONS && !this.#warned.many) {
      this.#warned.many = true;
      devWarn(`<glass-alert> has ${count} buttons. An alert has at most ${MAX_BUTTONS}; use an action sheet for more choices.`);
    }
    if (!this.#hasHeading() && !this.#warned.heading) {
      this.#warned.heading = true;
      devWarn('<glass-alert> has no heading. Set heading="..." or fill the heading slot: an alert says what it is about in a short title.');
    }
  }

  // Layout

  /**
   * Decides `stacked`. `auto` measures what the labels need, not what the layout gives them: the natural width of each label (the text
   * is on one line whatever the layout) plus the padding, against half the row. That does not depend on the answer, so there is no loop
   * between the observer and the state. Only while open: a closed dialog has no layout.
   */
  #measure(): void {
    const layout = BUTTON_LAYOUTS.includes(this.buttonLayout) ? this.buttonLayout : 'auto';
    if (layout !== 'auto') {
      this.setCustomState('stacked', layout === 'vertical');
      return;
    }
    if (!this.modalLayer.open) return;
    const buttons = this.#buttons();
    const row = this.renderRoot.querySelector<HTMLElement>('.buttons');
    if (!row || buttons.length < 2) {
      this.setCustomState('stacked', false);
      return;
    }
    if (buttons.length > 2) {
      this.setCustomState('stacked', true);
      return;
    }
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const cell = (row.clientWidth - gap * (buttons.length - 1)) / buttons.length;
    this.setCustomState('stacked', !buttons.every((button) => neededWidth(button) <= cell + FIT_TOLERANCE));
  }
}

/** One button of an alert made by {@link alert}. */
export interface GlassAlertAction {
  /** The text of the button. */
  label: string;
  /** The look and meaning of the button. `cancel` is what Esc chooses (with none, Esc does nothing); `primary` takes the focus. Default `normal`. */
  role?: 'normal' | 'primary' | 'destructive' | 'cancel';
  /** What the promise resolves with when this button is chosen. Default the label. */
  value?: string;
}

/** The options of {@link alert}. */
export interface GlassAlertOptions {
  /** The heading: what the alert is about, in a few words. */
  heading: string;
  /** More text under the heading. */
  message?: string;
  /** The buttons, at most three. Default one `OK` button with the `primary` role. */
  actions?: readonly GlassAlertAction[];
  /** Where the alert is added. Default `document.body`. */
  container?: Element;
  /** Settings set as attributes on the alert and on its buttons (the buttons belong to the page, not to the alert's shadow tree). */
  settings?: Partial<Record<'platform' | 'renderer' | 'glass-level' | 'accent' | 'motion', string>>;
  /** Aborting closes the alert and resolves `null`. */
  signal?: AbortSignal;
}

const DEFAULT_ACTIONS: readonly GlassAlertAction[] = [{ label: 'OK', role: 'primary' }];

/**
 * Shows an alert and tells which button the user chose. It registers `glass-alert` and its parts when they are not yet (`define(GlassAlert)`),
 * builds the alert and a `glass-button` for each action, adds it to the container, opens it and removes it after it closed.
 *
 * Resolves with the `value` of the chosen action (the label when it has none). Esc resolves with the value of the `cancel` action; with no
 * `cancel` action Esc does nothing and the alert stays open until a button is chosen. An abort, a removal from the DOM and an alert that
 * refused to open resolve `null`. It never rejects.
 *
 * It is also exported as `glassAlert`, for scripts where the name `alert` is the one of `window`.
 *
 * @example
 * const answer = await alert({
 *   heading: 'Delete the photo?',
 *   message: "You can't undo this.",
 *   actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Delete', role: 'destructive', value: 'delete' }],
 * });
 * if (answer === 'delete') remove();
 */
export function alert(options: GlassAlertOptions): Promise<string | null> {
  try {
    return showAlert(options);
  } catch (error) {
    devWarn(`alert() could not show the alert: ${error instanceof Error ? error.message : String(error)}`);
    return Promise.resolve(null);
  }
}

/** The helper's `didClose()` callbacks, one per open alert. The alert calls and removes its own, with the value that was chosen, if any. */
let settlerMap: WeakMap<GlassAlert, (chosen: string | undefined) => void> | undefined;

/** The map is made on first use, so importing this module runs nothing. */
function settlers(): WeakMap<GlassAlert, (chosen: string | undefined) => void> {
  settlerMap ??= new WeakMap();
  return settlerMap;
}

function showAlert(options: GlassAlertOptions): Promise<string | null> {
  const signal = options.signal;
  if (signal?.aborted) return Promise.resolve(null);
  const container = options.container ?? document.body;
  if (!container) {
    devWarn('alert() has no container: document.body does not exist yet. Pass options.container or call it after the body is parsed.');
    return Promise.resolve(null);
  }
  const actions = options.actions ?? DEFAULT_ACTIONS;
  if (actions.length > MAX_BUTTONS) devWarn(`alert() got ${actions.length} actions. An alert has at most ${MAX_BUTTONS}; use an action sheet for more choices.`);
  define(GlassAlert);

  const element = document.createElement(GlassAlert.tagName) as GlassAlert;
  element.heading = options.heading;
  element.message = options.message ?? '';
  const settings = Object.entries(options.settings ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  for (const [name, value] of settings) element.setAttribute(name, value);
  for (const action of actions) {
    const button = document.createElement('glass-button');
    button.textContent = action.label;
    button.setAttribute('value', action.value ?? action.label);
    if (action.role && action.role !== 'normal') button.setAttribute('button-role', action.role);
    for (const [name, value] of settings) button.setAttribute(name, value);
    element.append(button);
  }
  // Nothing chosen (Esc with a cancel action, a removal): the value of the cancel action, else `null`.
  const cancel = actions.find((action) => action.role === 'cancel');
  const fallback = cancel ? (cancel.value ?? cancel.label) : null;

  return new Promise<string | null>((resolve) => {
    let settled = false;
    const settle = (value: string | null, remove = true): void => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      settlers().delete(element);
      resolve(value);
      if (remove) element.remove();
    };
    const onAbort = (): void => {
      // Resolve now; the alert fades out, then goes.
      settle(null, false);
      void element.close().finally(() => element.remove());
    };
    settlers().set(element, (chosen) => settle(chosen !== undefined && chosen !== '' ? chosen : fallback));
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      container.append(element);
    } catch (error) {
      devWarn(`alert() could not add the alert: ${error instanceof Error ? error.message : String(error)}`);
      settle(null);
      return;
    }
    element.show().then(
      (opened) => {
        if (!opened) settle(null);
      },
      () => settle(null),
    );
  });
}

export { alert as glassAlert };

/** The role of a button: the attribute, else the property of a `glass-button` that was set but not rendered yet. */
function roleOf(button: HTMLElement): string {
  return button.getAttribute('button-role') ?? (button as HTMLElement & { buttonRole?: string }).buttonRole ?? 'normal';
}

/** What a button chooses: its `value` property when it is a non-empty string (a `glass-button` property that frameworks set does not reflect), else the `value` attribute, else its trimmed text. */
function valueOf(button: HTMLElement): string {
  const property = (button as HTMLElement & { value?: unknown }).value;
  if (typeof property === 'string' && property !== '') return property;
  const value = button.getAttribute('value');
  return value !== null && value !== '' ? value : (button.textContent ?? '').trim();
}

/** A button that cannot be pressed: disabled (own, `aria-disabled`) or loading. */
function isBlocked(button: HTMLElement): boolean {
  const state = button as HTMLElement & { disabled?: boolean; loading?: boolean };
  return (
    button.hasAttribute('disabled') ||
    state.disabled === true ||
    button.getAttribute('aria-disabled') === 'true' ||
    button.hasAttribute('loading') ||
    state.loading === true
  );
}

/** The width a button needs for its label on one line: the text, the padding and any visible icon, in layout px. */
function neededWidth(button: HTMLElement): number {
  const base = button.shadowRoot?.querySelector<HTMLElement>('[part~="base"]');
  const label = button.shadowRoot?.querySelector<HTMLElement>('[part~="label"]');
  if (base && label) {
    const style = getComputedStyle(base);
    const gap = parseFloat(style.columnGap) || 0;
    // The label clips its text, so its scroll width is the width the text wants.
    let width = label.scrollWidth + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    for (const child of base.children) {
      if (child === label || !(child instanceof HTMLElement) || child.offsetWidth === 0 || getComputedStyle(child).position === 'absolute') continue;
      width += child.offsetWidth + gap;
    }
    return width;
  }
  // A native button: the text range, undone for a scale that is still running (the layout width is the box without the transform).
  const style = getComputedStyle(button);
  const range = document.createRange();
  range.selectNodeContents(button);
  const scale = button.offsetWidth > 0 ? button.getBoundingClientRect().width / button.offsetWidth : 1;
  return range.getBoundingClientRect().width / (scale || 1) + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}
