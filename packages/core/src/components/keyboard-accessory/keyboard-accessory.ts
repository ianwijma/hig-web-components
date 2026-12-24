import { html, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassElement } from '../../glass-element';
import { CommandController } from '../../interaction/invoker';
import { isKeyboardOpen, readKeyboardInset, trackKeyboardInset, type KeyboardOpenView } from '../../layout/keyboard-inset';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSurface } from '../surface/surface';
import { keyboardAccessoryStyles } from './keyboard-accessory.styles';

/** The property that holds the bar above the keyboard. It keeps its last value while the bar leaves. */
const INSET = '--_inset';

/** Input types that take no text, so they open no keyboard. */
const NO_TEXT_TYPES = ['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'];

/** The focused element, looked up through the shadow roots. */
function deepActiveElement(): Element | null {
  let element: Element | null = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return element;
}

/** True for an element the user types in. */
function takesText(element: Element): boolean {
  if (element instanceof HTMLInputElement) return !NO_TEXT_TYPES.includes(element.type) && !element.readOnly && !element.disabled;
  if (element instanceof HTMLTextAreaElement) return !element.readOnly && !element.disabled;
  return element instanceof HTMLElement && element.isContentEditable;
}

/** The box of the caret in editable text, or `null`: a field has none that a page can read, and an empty line gives no box. */
function caretBox(field: Element): DOMRect | null {
  if (!(field instanceof HTMLElement) || !field.isContentEditable) return null;
  const selection = document.getSelection();
  if (!selection?.focusNode || !field.contains(selection.focusNode)) return null;
  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  return range.getClientRects()[0] ?? (selection.focusNode instanceof Element ? selection.focusNode : selection.focusNode.parentElement)?.getBoundingClientRect() ?? null;
}

/** The parent as it is drawn: the slot an element is in, else its parent, else the host of its shadow root. */
function flatParent(node: Node): Node | null {
  if (node instanceof Element && node.assignedSlot) return node.assignedSlot;
  return node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;
}

/** True when `node` is `ancestor` or inside it, through shadow roots and slots. */
function isWithin(node: Node, ancestor: Node): boolean {
  for (let at: Node | null = node; at; at = flatParent(at)) if (at === ancestor) return true;
  return false;
}

/**
 * A glass bar that sits above the on-screen keyboard (C2-19), for a few controls that belong to the field the user types in:
 * previous and next, a format button, Done. The HIG calls it an input accessory view.
 *
 * It shows while a text field has the focus **and** an on-screen keyboard is open, follows the keyboard, and is hidden without
 * one: on a desktop, or with a hardware keyboard, nothing shows. So never put something there that is not reachable elsewhere
 * too. `for` limits it to one field (or a form, or any element that holds the fields), so a page can have more than one bar.
 *
 * Put it anywhere in the page, but in the same dialog or sheet as its field: a modal makes everything outside it inert. It is
 * drawn in the top layer, so no `overflow` or `transform` of the page cuts it off.
 *
 * A press on the bar does not take the focus from the field, else the keyboard would close under the finger; a text field or a
 * select in the bar does get it. When the bar would cover the field, the page scrolls the field into view.
 *
 * No element does this on the web, so it is custom (D: Q18). The place comes from `visualViewport`. An app that lets the
 * keyboard resize the page (`interactive-widget=resizes-content`) or lie over it (`navigator.virtualKeyboard.overlaysContent`)
 * hides the keyboard from `visualViewport`: the bar then stays hidden.
 *
 * Buttons can close the keyboard without code: `commandfor` with the command `--dismiss`.
 *
 * It has no events of its own and is not a form control.
 *
 * @example
 * // <glass-text-field id="amount" aria-label="Amount" inputmode="decimal"></glass-text-field>
 * // <glass-keyboard-accessory id="bar" for="amount" label="Amount tools">
 * //   <glass-button variant="borderless">Paste</glass-button>
 * //   <glass-button slot="trailing" variant="borderless" commandfor="bar" command="--dismiss">Done</glass-button>
 * // </glass-keyboard-accessory>
 *
 * @tagname glass-keyboard-accessory
 *
 * @slot - The controls, from the inline start on.
 * @slot trailing - Controls at the inline end, for example Done.
 *
 * @csspart base - The bar, a named group.
 * @csspart surface - The glass surface of the bar. It holds the controls.
 *
 * @cssstate open - The bar shows.
 */
export class GlassKeyboardAccessory extends GlassElement {
  static tagName = 'glass-keyboard-accessory';

  /** @internal The elements the template uses. `define(GlassKeyboardAccessory)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles: CSSResultGroup = keyboardAccessoryStyles;

  /** `enter` and `exit` slide the bar out of and into the keyboard, with a fade. Reduce Motion: the fade only. */
  static motion: MotionMap = {
    enter: { token: 'spring.smooth' },
    exit: { token: 'spring.smooth' },
  };

  /** The `id` of the field the bar belongs to, or of an element that holds its fields. Empty: every text field of the page. */
  @property({ attribute: 'for', reflect: true })
  accessor htmlFor = '';

  /** The accessible name of the bar. `aria-label` and `aria-labelledby` on the host win. */
  @property()
  accessor label = '';

  readonly #motion = new MotionController(this);
  #open = false;
  #stopKeyboard: (() => void) | undefined;
  /** The field that was scrolled into view for the current keyboard. */
  #revealed: Element | null = null;

  constructor() {
    super();
    // The controllers register themselves with the host.
    new GlassLabelController(this, () => this.#bar, { fallbackName: () => this.label });
    new CommandController(this, { commands: { '--dismiss': () => this.dismiss() } });
    this.addEventListener('mousedown', this.#keepFocus);
  }

  /** True while the bar shows. */
  get open(): boolean {
    return this.#open;
  }

  /** Closes the on-screen keyboard: takes the focus from the field that has it. */
  dismiss(): void {
    const active = deepActiveElement();
    if (active instanceof HTMLElement) active.blur();
  }

  /** The window whose keyboard the bar follows. A story shows the bar in a frame with a fake one. */
  protected get keyboardView(): KeyboardOpenView {
    return window;
  }

  /** The field the bar belongs to now, or `null`: a text field with the focus, inside `for` when that is set. */
  protected activeField(): Element | null {
    const active = deepActiveElement();
    if (!active) return null;
    // A control in the bar itself (a search field) keeps the bar open.
    if (this.#open && isWithin(active, this)) return active;
    if (!takesText(active)) return null;
    if (!this.htmlFor) return active;
    const owner = (this.getRootNode() as Document | ShadowRoot).getElementById?.(this.htmlFor);
    return owner && isWithin(active, owner) ? active : null;
  }

  get #bar(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.bar') ?? null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const view = this.keyboardView;
    const viewport = view.visualViewport;
    const stopInset = trackKeyboardInset(this, { view });
    // Not `onChange` of the tracker: that is for a change of the inset. A keyboard that opens while iOS pans the page to a field at the
    // bottom leaves the inset at 0, and the bar must open (and close) all the same.
    viewport?.addEventListener('resize', this.#onResize);
    viewport?.addEventListener('scroll', this.#sync);
    this.#stopKeyboard = () => {
      stopInset();
      viewport?.removeEventListener('resize', this.#onResize);
      viewport?.removeEventListener('scroll', this.#sync);
    };
    document.addEventListener('focusin', this.#sync);
    document.addEventListener('focusout', this.#onFocusout);
  }

  override disconnectedCallback(): void {
    this.#stopKeyboard?.();
    this.#stopKeyboard = undefined;
    document.removeEventListener('focusin', this.#sync);
    document.removeEventListener('focusout', this.#onFocusout);
    // The browser takes a removed element out of the top layer. No exit motion: there is nothing to draw it on.
    this.#setOpen(false);
    super.disconnectedCallback();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // `for` may have changed, and the keyboard may be open already when the bar is added.
    this.#sync();
  }

  protected override render(): TemplateResult {
    return html`<div class="bar" part="base" role="group" popover="manual">
      <glass-surface class="surface" part="surface" radius="capsule"
        ><div class="items"><slot></slot><span class="trailing"><slot name="trailing"></slot></span></div
      ></glass-surface>
    </div>`;
  }

  #setOpen(open: boolean): void {
    this.#open = open;
    this.setCustomState('open', open);
  }

  /** Shows, moves or hides the bar: the one place that decides. */
  readonly #sync = (): void => {
    const bar = this.#bar;
    if (!this.hasUpdated || !this.isConnected || !bar) return;
    const field = isKeyboardOpen(this.keyboardView) ? this.activeField() : null;
    if (!field) {
      this.#revealed = null;
      if (this.#open) void this.#hide(bar);
      return;
    }
    this.style.setProperty(INSET, `${readKeyboardInset(this.keyboardView)}px`);
    if (!this.#open) this.#show(bar);
    // Once per field: a scroll of the user afterwards is theirs.
    if (field === this.#revealed || isWithin(field, this)) return;
    this.#revealed = field;
    this.#reveal(field, bar);
  };

  /** The keyboard opened, closed or changed its height: the bar may cover the field again. */
  readonly #onResize = (): void => {
    this.#revealed = null;
    this.#sync();
  };

  /** Focus that moves from one field to the next leaves the first one before it reaches the second. */
  readonly #onFocusout = (): void => {
    setTimeout(this.#sync);
  };

  #show(bar: HTMLElement): void {
    this.#setOpen(true);
    const leaving = bar.matches(':popover-open');
    if (!leaving) bar.showPopover();
    // A bar that was still leaving comes back from where it is.
    const from = leaving ? undefined : { y: bar.offsetHeight, opacity: 0 };
    void this.#motion.run('enter', { y: 0, opacity: 1 }, { target: bar, from });
  }

  async #hide(bar: HTMLElement): Promise<void> {
    this.#setOpen(false);
    await this.#motion.run('exit', { y: bar.offsetHeight, opacity: 0 }, { target: bar });
    // Shown again meanwhile, or removed from the page.
    if (!this.#open && bar.matches(':popover-open')) bar.hidePopover();
  }

  /**
   * Scrolls the field out from under the bar. The browser only knows the keyboard, not the bar on top of it. In editable text it is
   * the line with the caret that has to show. What has to show never leaves at the top: the start of a tall text area stays in view.
   */
  #reveal(field: Element, bar: HTMLElement): void {
    const margin = parseFloat(getComputedStyle(bar).marginBlockEnd) || 0;
    // The place of the bar without its enter motion.
    const limit = bar.offsetTop - margin;
    const top = this.keyboardView.visualViewport?.offsetTop ?? 0;
    for (let at = flatParent(field); at; at = flatParent(at)) {
      const box = caretBox(field) ?? field.getBoundingClientRect();
      const page = at === document.scrollingElement;
      if (!(at instanceof HTMLElement) || !(page || /^(auto|scroll)$/.test(getComputedStyle(at).overflowY))) continue;
      const room = box.top - (page ? top : Math.max(top, at.getBoundingClientRect().top));
      const by = Math.min(box.bottom - limit, room);
      if (by > 0) at.scrollTop += by;
    }
  }

  /** A press on the bar keeps the focus, and so the keyboard, where it is. A control that needs the focus gets it. */
  readonly #keepFocus = (event: MouseEvent): void => {
    const needsFocus = event.composedPath().some((node) => node instanceof Element && (takesText(node) || node.matches('select, input[type="range"]')));
    if (!needsFocus) event.preventDefault();
  };
}
