import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { setAriaElements } from '../../a11y/aria';
import { GlassPreferencesController } from '../../a11y/preferences';
import { slotHasContent } from '../../a11y/slot-content';
import { GlassElement } from '../../glass-element';
import { tablerX } from '../../icons/tabler.generated';
import { DEFAULT_CLOSE_LABEL } from '../../locale/strings';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { GlassButton } from '../button/button';
import { tipLayoutStyles } from '../popover-tip/popover-tip.styles';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { inlineTipStyles } from './inline-tip.styles';

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';

function isTabbable(element: Element): boolean {
  if (!element.matches(FOCUSABLE)) return false;
  if (element.getAttribute('tabindex')?.startsWith('-')) return false;
  if ((element as HTMLButtonElement).disabled) return false;
  return element.checkVisibility?.() ?? true;
}

/**
 * Walks the composed tree of `nodes` in document order and collects what the Tab key reaches. Shadow roots are
 * entered, slots are followed to their assigned nodes. `marker` is not entered: its position in the list is `state.at`.
 */
function collectTabbable(nodes: Iterable<Node>, marker: Element, out: Element[], state: { at: number }): void {
  for (const child of Array.from(nodes)) {
    if (!(child instanceof Element)) continue;
    if (child === marker) {
      state.at = out.length;
      continue;
    }
    if (child.localName === 'slot') {
      const assigned = (child as HTMLSlotElement).assignedNodes({ flatten: true });
      if (assigned.length > 0) {
        collectTabbable(assigned, marker, out, state);
        continue;
      }
    }
    if (isTabbable(child)) out.push(child);
    collectTabbable((child.shadowRoot ?? child).childNodes, marker, out, state);
  }
}

/** The element that gets the focus when `tip` goes away: the next tabbable one after it, else the previous one. */
function neighbourToFocus(tip: Element): HTMLElement | null {
  const out: Element[] = [];
  const state = { at: -1 };
  collectTabbable(tip.getRootNode().childNodes, tip, out, state);
  if (state.at < 0) return null;
  return (out[state.at] ?? out[state.at - 1] ?? null) as HTMLElement | null;
}

/**
 * An inline tip: the same content as `glass-popover-tip` (accent icon, bold title, grey message, small close button,
 * separator and text actions) as a solid grey card in the page flow (S09-c). No glass, no arrow, not a popover.
 *
 * It is shown by default. Its visibility is the native `hidden` attribute on the host. `show()`, `hide()` and
 * `toggle()` change it and send the native `ToggleEvent`s of the popover API: `beforetoggle` first (cancelable: `preventDefault()`
 * keeps the tip as it is), then `toggle` once it changed. The close button calls `hide()`. Setting `hidden` yourself
 * dispatches nothing. The tip does not remember that it was dismissed: the app listens and stores it (S09-g).
 *
 * When the tip had the focus (the user pressed the close button) and goes away, focus moves to the next focusable
 * element after it, else the one before it, so it is not lost to the page.
 *
 * Accessibility: an `aside` landmark labelled by the element in the `title` slot. In forced colours the card is `Canvas` with
 * a `CanvasText` border; Increase Contrast adds a border.
 *
 * @tagname glass-inline-tip
 *
 * @slot icon - An accent coloured icon at the inline start, for example a `glass-tabler-icon`. Empty: it collapses.
 * @slot title - The bold title. Put it in an element with `slot="title"`. It labels the tip.
 * @slot - The message, in the grey secondary colour.
 * @slot actions - Text actions below a separator, for example `glass-button variant="borderless"`. Empty: the separator and the row collapse.
 * @csspart base - The `aside` card.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart title - The wrapper of the title slot.
 * @csspart message - The wrapper of the message.
 * @csspart close - The small close button.
 * @csspart separator - The line above the actions.
 * @csspart actions - The row of actions.
 * @cssprop {<length>} [--glass-tip-padding] - Padding of the tip (provisional, TipKit is not in the kit). iOS 16, macOS 12.
 * @cssprop {<length>} [--glass-tip-gap] - Gap between the parts (provisional). iOS 12, macOS 8.
 * @cssprop {<length>} [--glass-tip-icon-size] - Size of the icon (provisional). iOS 34, macOS 24.
 * @fires beforetoggle - Before `show()` or `hide()` changes the tip. Cancelable. A native `ToggleEvent`.
 * @fires toggle - After `show()` or `hide()` changed the tip. A native `ToggleEvent`.
 *
 * @attr {boolean} hidden - The tip is dismissed. Native attribute.
 * @attr {string} close-label - Accessible name of the close button. Default `Close`.
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassInlineTip extends GlassElement {
  static tagName = 'glass-inline-tip';

  /** @internal The elements the template uses. `define(GlassInlineTip)` registers them first (G26-e). */
  static dependencies = [GlassButton, GlassTablerIcon];

  static override styles = [tipLayoutStyles, inlineTipStyles];

  /** Accessible name of the close button. `null` (the default) is the English `Close`; localise with this attribute. */
  @property({ attribute: 'close-label' })
  accessor closeLabel: string | null = null;

  readonly #preferences = new GlassPreferencesController(this);

  /** Whether the tip is shown (no `hidden` attribute). */
  get open(): boolean {
    return !this.hidden;
  }

  /** Shows the tip. Sends `beforetoggle` (cancelable) and `toggle`. Does nothing when it is shown already. */
  show(): void {
    this.#change(true);
  }

  /** Hides the tip. Sends `beforetoggle` (cancelable) and `toggle`. Does nothing when it is hidden already. */
  hide(): void {
    this.#change(false);
  }

  /** Hides a shown tip, shows a hidden one. */
  toggle(): void {
    this.#change(!this.open);
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['closeLabel']);
    super.connectedCallback();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override render(): TemplateResult {
    return html`<aside class="base" part="base">
      <div class="tip">
        <div class=${classMap({ icon: true, empty: !this.#hasIcon })} part="icon"><slot name="icon" @slotchange=${this.#measureSlots}></slot></div>
        <div class="text">
          <div class="title" part="title"><slot name="title" @slotchange=${this.#label}></slot></div>
          <div class="message" part="message"><slot></slot></div>
        </div>
        <glass-button
          class="dismiss"
          part="close"
          type="button"
          variant="borderless"
          control-size="small"
          aria-label=${this.closeLabel || DEFAULT_CLOSE_LABEL}
          @click=${this.#onClose}
        >
          <glass-tabler-icon .icon=${tablerX} aria-hidden="true"></glass-tabler-icon>
        </glass-button>
        <div class=${classMap({ separator: true, empty: !this.#hasActions })} part="separator"></div>
        <div class=${classMap({ actions: true, empty: !this.#hasActions })} part="actions">
          <slot name="actions" @slotchange=${this.#measureSlots}></slot>
        </div>
      </div>
    </aside>`;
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

  /** Calls `hide()` itself, so an ancestor that cancels the click cannot keep the tip. */
  readonly #onClose = (): void => {
    this.hide();
  };

  /** The card is named by the elements of the title slot. */
  readonly #label = (): void => {
    const aside = this.renderRoot.querySelector('aside');
    if (!aside) return;
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('slot[name="title"]');
    const titles = slot?.assignedElements({ flatten: true }) ?? [];
    if (Reflect.has(aside, 'ariaLabelledByElements')) {
      setAriaElements(aside, 'ariaLabelledByElements', titles);
    } else if (titles.length > 0) {
      aside.setAttribute('aria-label', titles.map((title) => title.textContent?.trim() ?? '').join(' '));
    } else {
      aside.removeAttribute('aria-label');
    }
  };

  #change(open: boolean): void {
    if (open === this.open) return;
    const oldState = open ? 'closed' : 'open';
    const newState = open ? 'open' : 'closed';
    const before = new ToggleEvent('beforetoggle', { cancelable: true, oldState, newState });
    if (!this.dispatchEvent(before)) return;
    // Focus is lost to the page when the focused close button disappears: keep the neighbour in mind first.
    const hadFocus = !open && this.matches(':focus-within');
    this.hidden = !open;
    if (hadFocus) neighbourToFocus(this)?.focus();
    this.dispatchEvent(new ToggleEvent('toggle', { oldState, newState }));
  }
}
