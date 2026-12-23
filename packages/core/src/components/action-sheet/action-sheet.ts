import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassAnchoredDialogBase, type GlassDialogPlacement } from '../../bases/anchored-dialog-base';
import { devWarn } from '../../config/dev';
import { choiceButtonStyles, isBlocked, prepareButton, roleOf, slottedElements, valueOf } from '../../interaction/choice-buttons';
import { DEFAULT_CANCEL_LABEL } from '../../locale/strings';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { actionSheetStyles } from './action-sheet.styles';

/** How an action sheet is shown (`presentation` attribute). */
export type GlassActionSheetPresentation = 'auto' | 'stack' | 'popover' | 'alert';

/** When the built-in cancel button is drawn (`cancel-button` attribute). */
export type GlassActionSheetCancelButton = 'always' | 'automatic';

const PRESENTATIONS:readonly GlassActionSheetPresentation[] = ['auto', 'stack', 'popover', 'alert'];

/** The `returnValue` of the built-in cancel button. A fixed word: its label is translated. */
const CANCEL_VALUE = 'cancel';

/**
 * An action sheet (S21, C4-17): the choices that belong to something the user just started, such as "Delete draft" or "Save draft" after
 * Cancel in a mail. It is a modal native `<dialog>` in the top layer (see {@link GlassDialogBase}: `open`, `show()`, `close()`,
 * `requestClose()`, `closedby`, `returnValue`, and the `cancel`, `close`, `beforetoggle` and `toggle` events on the host) on a
 * `glass-surface`.
 *
 * - **Presentation.** `presentation="auto"` (default) follows Apple: on iOS a stack at the bottom edge in compact width and a popover with an
 *   arrow at its source in regular width; on macOS an alert in the middle of the window. `stack`, `popover` and `alert` force one. It is
 *   read when the sheet opens. `sheet-by` says whether the window or the container counts, as for `glass-popover`.
 * - **Source.** The popover points at the button that opened it: `<button commandfor="id" command="--show">`, `show(button)` from code, or
 *   the `source` property. Without one (or when it is not on screen) the sheet is in the middle of the window.
 * - **Actions.** The default slot holds the buttons: `glass-button` or a native `<button>`. A click closes the sheet with the button's `value`
 *   (else its trimmed text) as `returnValue`, without a `cancel` event. A disabled or loading button and a prevented click choose nothing.
 *   They are one column: `button-role="destructive"` on top (HIG), then the others in their own order. It is CSS `order`: the light DOM is
 *   never moved, so the Tab order is the document order. Put a destructive action first in the markup too.
 * - **Cancel.** There is always a way out. The stack and the alert draw a cancel button at the bottom (`cancel-label`, default `Cancel`), with
 *   the `returnValue` `cancel`. The popover has none by default, as on iPad: a tap outside cancels. `cancel-button="always"` draws it there
 *   too. A button of the app with `button-role="cancel"` is always shown, in every presentation, and takes the place of the built-in one,
 *   with its own value (not while it is disabled or loading). Esc, Android Back,
 *   `requestClose()` and a tap outside (`closedby="any"`) are the same choice, after a cancelable `cancel` event on the host.
 * - **Focus.** When it opens, focus goes to a slotted `[autofocus]` element, else the first enabled action that is not destructive, else the
 *   cancel button, so Return never destroys something by default. It returns to the opener afterwards.
 * - **Buttons.** A `glass-button` without `variant` gets `bordered`, a button without `type` gets `button`. The buttons belong to the page,
 *   so they follow the settings of the page (or of a `glass-config` around the sheet), not the attributes of the sheet.
 * - **Small windows.** The text and the actions scroll when they do not fit (HIG: avoid it); the built-in cancel button stays in view.
 * - **Motion.** The stack slides up, the popover grows out of its source, the alert settles from a little larger. Reduce Motion: a fade.
 * - **Names.** The heading names the dialog and the message describes it; `aria-label`, `aria-labelledby` and `aria-describedby` on the host
 *   win. The role is `alertdialog` in the middle of the window, else `dialog`.
 *
 * @example
 * // <button commandfor="draft" command="--show">Cancel</button>
 * // <glass-action-sheet id="draft" heading="Keep this draft?">
 * //   <glass-button button-role="destructive" value="delete">Delete draft</glass-button>
 * //   <glass-button value="save">Save draft</glass-button>
 * // </glass-action-sheet>
 * // draft.addEventListener('close', () => console.log(draft.returnValue)); // "delete", "save" or "cancel"
 *
 * @tagname glass-action-sheet
 *
 * @slot - The actions: `glass-button` or `<button>`.
 * @slot heading - The heading as rich text. Wins over the `heading` attribute.
 * @slot message - The message as rich text. Wins over the `message` attribute.
 *
 * @csspart surface - The `glass-surface` that is the body of the sheet.
 * @csspart body - The box inside the surface.
 * @csspart text - The box of the heading and the message.
 * @csspart heading - The heading.
 * @csspart message - The message.
 * @csspart buttons - The column of actions.
 * @csspart cancel - The built-in cancel button (a `glass-button`).
 *
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the sheet besides a button. Default `any`: Esc and a tap outside.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the body (setting).
 * @attr {string} glass-level - See-through level of the body (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @cssprop [--glass-modal-scrim] - The colour of the dim behind a stack or an alert. A popover has none.
 */
export class GlassActionSheet extends GlassAnchoredDialogBase {
  static tagName = 'glass-action-sheet';

  /** @internal The elements the template uses. `define(GlassActionSheet)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassButton];

  static override styles: CSSResultGroup = [GlassAnchoredDialogBase.styles, choiceButtonStyles, actionSheetStyles];

  /** The heading, as text: one line. */
  @property()
  accessor heading = '';

  /** The message, as text. Only when the heading does not say enough. */
  @property()
  accessor message = '';

  /** `auto` (by platform and width), `stack` (bottom edge), `popover` (at the source) or `alert` (middle of the window). */
  @property({ reflect: true })
  accessor presentation: GlassActionSheetPresentation = 'auto';

  /** The label of the built-in cancel button. Default `Cancel`. */
  @property({ attribute: 'cancel-label' })
  accessor cancelLabel = '';

  /** When the built-in cancel button is drawn: `automatic` (not in a popover that a tap outside closes, as on iPad) or `always`. A cancel button of the app is always shown. */
  @property({ attribute: 'cancel-button', reflect: true })
  accessor cancelButton: GlassActionSheetCancelButton = 'automatic';

  #warned = false;
  /** Watches the slotted content: text put into an empty `<span slot="heading">`, or a role that changes, makes no `slotchange`. */
  #mutations: MutationObserver | undefined;

  constructor() {
    super();
    this.addEventListener('click', this.#onClick);
    this.addEventListener('cancel', this.#onCancel);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#mutations ??= new MutationObserver(() => this.requestUpdate());
    this.#mutations.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['button-role', 'slot', 'disabled', 'aria-disabled', 'loading'] });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#mutations?.disconnect();
  }

  protected override resolvePlacement(): GlassDialogPlacement {
    switch (this.presentation) {
      case 'stack':
        return 'bottom';
      case 'popover':
        return 'anchored';
      case 'alert':
        return 'centred';
      default:
        if (this.resolvedPlatform === 'macos') return 'centred';
        return this.isCompact() ? 'bottom' : 'anchored';
    }
  }

  protected override get dialogRole(): 'dialog' | 'alertdialog' {
    return this.placement === 'centred' ? 'alertdialog' : 'dialog';
  }

  // Content

  #actions(): HTMLElement[] {
    return slottedElements(this.renderRoot?.querySelector<HTMLSlotElement>('slot:not([name])'));
  }

  /** The app's own cancel button, when it can be pressed: a disabled or loading one does not take the place of the built-in one. Read from the children, so it is right before the slot has rendered. */
  #ownCancel(): HTMLElement | undefined {
    return [...this.children].find((child): child is HTMLElement => child instanceof HTMLElement && !child.slot && roleOf(child) === 'cancel' && !isBlocked(child));
  }

  /** Whether the built-in cancel button is drawn. */
  #showsCancel(): boolean {
    if (this.#ownCancel()) return false;
    // A popover that a tap outside does not close needs the button: touch has no other way to cancel.
    return this.cancelButton === 'always' || this.placement !== 'anchored' || this.closedBy !== 'any';
  }

  #has(name: 'heading' | 'message'): boolean {
    return (
      this[name].trim() !== '' ||
      [...this.children].some((child) => child.slot === name && ((child.textContent ?? '').trim() !== '' || child.children.length > 0))
    );
  }

  protected override renderDialog(): TemplateResult {
    const heading = this.#has('heading');
    const message = this.#has('message');
    return html`<glass-surface part="surface" class="surface" radius="alert" data-tail-side=${this.tail?.side ?? nothing} .tail=${this.tail}>
      <div class="body" part="body">
        <div class="scroll">
          <div class="text" part="text" ?hidden=${!heading && !message}>
            <div class="heading" part="heading" ?hidden=${!heading}><slot name="heading">${this.heading}</slot></div>
            <div class="message" part="message" ?hidden=${!message}><slot name="message">${this.message}</slot></div>
          </div>
          <div class="buttons" part="buttons"><slot @slotchange=${this.#prepare}></slot></div>
        </div>
        <div class="buttons footer" ?hidden=${!this.#showsCancel()}>
          <glass-button class="own-button" part="cancel" type="button" variant="bordered" button-role="cancel" @click=${this.#onOwnCancel}
            >${this.cancelLabel || DEFAULT_CANCEL_LABEL}</glass-button
          >
        </div>
      </div>
    </glass-surface>`;
  }

  protected override dialogLabelElements(): readonly Element[] {
    const heading = this.renderRoot?.querySelector('.heading');
    return heading && this.#has('heading') ? [heading] : [];
  }

  protected override dialogDescriptionElements(): readonly Element[] {
    const message = this.renderRoot?.querySelector('.message');
    return message && this.#has('message') ? [message] : [];
  }

  readonly #prepare = (): void => {
    for (const button of this.#actions()) prepareButton(button);
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('presentation') && !PRESENTATIONS.includes(this.presentation)) {
      devWarn(`Invalid presentation "${this.presentation}" on <glass-action-sheet>. Use ${PRESENTATIONS.join(', ')}. It is "auto".`);
    }
  }

  // Choosing

  /** A click on an action closes the sheet with its value. The host listener runs last on the way up, so a button that prevented its click is seen. */
  readonly #onClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || !this.open) return;
    const path = event.composedPath();
    const button = this.#actions().find((candidate) => path.includes(candidate));
    if (button && !isBlocked(button)) void this.close(valueOf(button));
  };

  readonly #onOwnCancel = (): void => {
    if (this.open) void this.close(CANCEL_VALUE);
  };

  /** A close request (Esc, Back, a tap outside, `requestClose()`) is the cancel choice. Later listeners may still prevent it, so the value is set after them; a value the request carries wins when the dialog closes. */
  readonly #onCancel = (event: Event): void => {
    if (event.target !== this) return;
    queueMicrotask(() => {
      if (event.defaultPrevented) return;
      const own = this.#ownCancel();
      this.returnValue = own ? valueOf(own) : CANCEL_VALUE;
    });
  };

  protected override didOpen(): void {
    this.#prepare();
    super.didOpen();
    const buttons = this.#actions().filter((button) => !isBlocked(button));
    const target =
      this.querySelector<HTMLElement>('[autofocus]') ??
      buttons.find((button) => !['destructive', 'cancel'].includes(roleOf(button))) ??
      buttons.find((button) => roleOf(button) === 'cancel') ??
      this.renderRoot.querySelector<HTMLElement>('.footer:not([hidden]) .own-button') ??
      this.renderRoot.querySelector<HTMLElement>('dialog');
    target?.focus({ preventScroll: true });
    if (!this.#warned && this.#actions().every((button) => roleOf(button) === 'cancel')) {
      this.#warned = true;
      devWarn('<glass-action-sheet> has no action besides cancel. Put the choices in it as glass-button or <button> elements.');
    }
  }
}
