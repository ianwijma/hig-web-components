import { html, type PropertyValues, type TemplateResult } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { setAriaElements } from '../../a11y/aria';
import { slotHasContent } from '../../a11y/slot-content';
import { GlassPopoverBase, popoverBaseStyles } from '../../bases/popover-base';
import type { GlassLevel } from '../../config/settings';
import { tablerX } from '../../icons/tabler.generated';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { popoverTipStyles, tipLayoutStyles } from './popover-tip.styles';

/**
 * A popover tip: a small glass popover that points at a control and teaches the user something, laid out like Apple's
 * TipKit (S09-b): an accent icon at the inline start, a bold title, a grey message, a small close button at the top
 * end, and below a separator with text actions.
 *
 * The app opens it, with `tip.showPopover({ source: control })` or with `commandfor`, and decides when. The close
 * button, light dismiss and Esc close it (native `popover="auto"`, the default). A tip does not remember that it was
 * dismissed: it sends the native `toggle` event and the app stores it (S09-g). Unlike `glass-popover` it stays a popover in
 * compact width, it never becomes a sheet (TipKit keeps popover tips as popovers on iPhone).
 *
 * ```html
 * <glass-popover-tip id="tip" placement="bottom">
 *   <glass-tabler-icon slot="icon" ...></glass-tabler-icon>
 *   <span slot="title">Try the new search</span>
 *   Search all your albums at once.
 *   <glass-button slot="actions" variant="borderless">Learn more</glass-button>
 * </glass-popover-tip>
 * ```
 *
 * Accessibility: the host has role `dialog` (not modal) and is labelled by the element in the `title` slot. Give the
 * close button its words with `close-label` when the page is not English. In forced colours the tip is `Canvas` with a
 * `CanvasText` border and has no arrow. The glass level is `thick` by default (decision S09-h).
 *
 * Server markup: write `popover` on the tag (`<glass-popover-tip popover>`), so the user agent hides it before it is upgraded.
 *
 * @tagname glass-popover-tip
 *
 * @slot icon - An accent coloured icon at the inline start, for example a `glass-tabler-icon`. Empty: it collapses.
 * @slot title - The bold title. Put it in an element with `slot="title"`. It labels the dialog.
 * @slot - The message, in the grey secondary colour.
 * @slot actions - Text actions below a separator, for example `glass-button variant="borderless"`. Empty: the separator and the row collapse.
 * @csspart surface - The glass surface behind the content.
 * @csspart body - The box that holds the layout.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart title - The wrapper of the title slot.
 * @csspart message - The wrapper of the message.
 * @csspart close - The small close button.
 * @csspart separator - The line above the actions.
 * @csspart actions - The row of actions.
 * @csspart panel - The box that holds the surface and the body.
 * @cssprop {<length>} [--glass-tip-padding] - Padding of the tip (provisional, TipKit is not in the kit). iOS 16, macOS 12.
 * @cssprop {<length>} [--glass-tip-gap] - Gap between the parts (provisional). iOS 12, macOS 8.
 * @cssprop {<length>} [--glass-tip-icon-size] - Size of the icon (provisional). iOS 34, macOS 24.
 * @fires beforetoggle - Before it opens or closes. Only an open (`newState` `open`) is cancelable: `preventDefault()` keeps it closed. A close cannot be cancelled. Native `ToggleEvent`.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`.
 *
 * @attr {'auto' | 'manual'} [popover=auto] Native popover mode. `auto` (default) has light dismiss and Esc, `manual` has neither. The wrappers print it in server markup, so the page hides the content until the element is upgraded.
 * @attr {'top' | 'bottom' | 'start' | 'end'} placement - Side of the anchor. Default `bottom`.
 * @attr {string} close-label - Accessible name of the close button. Default `Close`.
 * @attr {string} glass-level - Glass level (setting). Default `thick`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassPopoverTip extends GlassPopoverBase {
  static tagName = 'glass-popover-tip';

  /** @internal The elements the template uses. `define(GlassPopoverTip)` registers them first (G26-e). */
  static override dependencies = [GlassSurface, GlassButton, GlassTablerIcon];

  /** A tip stays a popover in compact width. */
  static override sheetInCompact = false;

  static override defaultGlassLevel: GlassLevel = 'thick';

  static override styles = [...popoverBaseStyles, tipLayoutStyles, popoverTipStyles];

  override connectedCallback(): void {
    super.connectedCallback();
    this.internals.role = 'dialog';
  }

  protected override render(): TemplateResult {
    return this.renderPanel(html`<div class="tip">
      <div class=${classMap({ icon: true, empty: !this.#hasIcon })} part="icon"><slot name="icon" @slotchange=${this.#measureSlots}></slot></div>
      <div class="text">
        <div class="title" part="title"><slot name="title" @slotchange=${this.#label}></slot></div>
        <div class="message" part="message"><slot></slot></div>
      </div>
      <button class="dismiss" part="close" type="button" aria-label=${this.closeLabelText()} @click=${this.#hide}>
        <glass-tabler-icon .icon=${tablerX} aria-hidden="true"></glass-tabler-icon>
      </button>
      <div class=${classMap({ separator: true, empty: !this.#hasActions })} part="separator"></div>
      <div class=${classMap({ actions: true, empty: !this.#hasActions })} part="actions">
        <slot name="actions" @slotchange=${this.#measureSlots}></slot>
      </div>
    </div>`);
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#label();
    this.#measureSlots();
  }

  #hasIcon = false;
  #hasActions = false;

  /** Collapses the icon box, or the separator and the actions row, while their slot is empty. */
  readonly #measureSlots = (): void => {
    const icon = slotHasContent(this.renderRoot.querySelector<HTMLSlotElement>('slot[name="icon"]'));
    const actions = slotHasContent(this.renderRoot.querySelector<HTMLSlotElement>('slot[name="actions"]'));
    if (icon === this.#hasIcon && actions === this.#hasActions) return;
    this.#hasIcon = icon;
    this.#hasActions = actions;
    this.requestUpdate();
  };

  /** Calls `hidePopover()` itself, so an ancestor that cancels the click cannot keep the tip open. */
  readonly #hide = (): void => {
    if (this.matches(':popover-open')) this.hidePopover();
  };

  /** The dialog is named by the elements of the title slot. */
  readonly #label = (): void => {
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('slot[name="title"]');
    const titles = slot?.assignedElements({ flatten: true }) ?? [];
    if (Reflect.has(this.internals, 'ariaLabelledByElements')) {
      setAriaElements(this.internals, 'ariaLabelledByElements', titles);
    } else {
      // No element reflection on ElementInternals: fall back to the text of the title.
      this.internals.ariaLabel = titles.map((title) => title.textContent?.trim() ?? '').join(' ') || null;
    }
  };
}
