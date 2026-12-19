import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { segmentedBaseStyles } from '../../bases/segmented-base.styles';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { FocusRingController } from '../../interaction/focus-ring';
import { isComposing, navigationAction } from '../../interaction/key-map';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSegment } from '../segment/segment';
import { tabViewStyles } from './tab-view.styles';

/** When a key moves the selection: `automatic` (the selection follows focus, the default) or `manual` (Space or Enter selects). */
export type GlassTabViewActivation = 'automatic' | 'manual';

const ACTIVATIONS: readonly GlassTabViewActivation[] = ['automatic', 'manual'];

/** Where the thumb is: the index of the tab it covers (0 for the first). A motion channel on `.base`, read by the segmented styles. */
const POSITION = '--glass-segmented-position';

/** A tab as the view sees it: its segment, its pane and what the markup needs. */
interface TabItem {
  readonly element: HTMLElement;
  /** Index among all `glass-segment` children, hidden ones included: the pane with the same index belongs to it. */
  readonly index: number;
  /** The `value` attribute, else the index as a string. */
  readonly key: string;
  /** The `label` attribute (an icon-only tab), trimmed, or `null`. */
  readonly label: string | null;
  readonly disabled: boolean;
  readonly pane: HTMLElement | undefined;
}

/**
 * A tab view (C5-16): a row of tabs over a content area, like `NSTabView` on macOS and a segmented row above a box on
 * iPadOS and iOS. Follows the APG Tabs pattern. The tabs are `glass-segment` children (the same tag as in the segmented control)
 * and the panes are children with `slot="panel"`; the first pane belongs to the first tab, the second to the second, and so on
 * (matched by order, D: S35-a). A tab without a pane has an empty panel, and a pane without a tab is not shown.
 *
 * The row of tabs has the role `tablist` (named by `aria-label` or `aria-labelledby` on the host) and is drawn like a segmented
 * control: the same track, thumb, sizes and tokens. Each tab is a `role="tab"` with `aria-selected` and `aria-controls`. Each pane
 * sits in a `role="tabpanel"` wrapper in the shadow root with `tabindex="0"` and `aria-labelledby` its tab, put there with manual
 * slot assignment, so the markup you wrote is never changed. Only the selected panel is shown (the others are `hidden`, so not in
 * the Tab order). An icon-only tab needs a `label` attribute on its segment. The content area has the look and tokens of
 * `glass-box`, but it is no `<fieldset>`: it would be a second group. macOS draws the row centred and half over the top edge of
 * the box; iOS draws it centred above the box.
 *
 * Selection (D: S35-j): always one enabled tab is selected. `value` is the `value` of the selected segment (its index as a
 * string without one); a `value` that matches nothing is kept and selects when its segment arrives; without a choice the
 * first enabled tab is selected. A disabled or removed selected tab hands the selection to the next enabled one, without an event.
 * A change by the user fires the native `input` (bubbles, composed) and then `change` (bubbles), once, only on a real change;
 * `value` set from code fires nothing. No custom events (P6). Not form-associated. If the focus is inside a pane or on a panel
 * that a change hides, or on a tab that a change disables or hides, the focus moves to the selected tab.
 *
 * Keys (APG Tabs, horizontal): Left and Right (swapped in right-to-left text), Home, End; focus wraps and disabled tabs are
 * skipped; Up and Down do nothing. `activation="automatic"` (default, D: P19) selects with the focus; `manual` only moves the
 * focus, Space or Enter select. Tab goes from the selected tab to its panel.
 *
 * Before the element is defined its children show as plain text. Hide them until then with
 * `glass-tab-view:not(:defined) > [slot="panel"] { display: none; } glass-tab-view:not(:defined) > glass-segment { visibility: hidden; }`.
 *
 * @example
 * // <glass-tab-view aria-label="Settings" value="general">
 * //   <glass-segment value="general">General</glass-segment>
 * //   <glass-segment value="advanced">Advanced</glass-segment>
 * //   <div slot="panel">General settings</div>
 * //   <div slot="panel">Advanced settings</div>
 * // </glass-tab-view>
 *
 * @tagname glass-tab-view
 *
 * @fires input - The user selected another tab (click, tap or key). Native event, bubbles and is composed. Fired before `change`, once per change.
 * @fires change - The user selected another tab. Native event, bubbles. Fired once per change, only if the selection changed.
 *
 * @slot - The `glass-segment` tabs.
 * @slot panel - The panes, one for each tab, in the order of the tabs. Each one is assigned to its own `role="tabpanel"` wrapper.
 *
 * @csspart base - The row of tabs (`role="tablist"`): the track and the thumb.
 * @csspart thumb - The thumb under the selected tab.
 * @csspart tab - One tab (`role="tab"`).
 * @csspart box - The content area.
 * @csspart panel - The wrapper of one pane (`role="tabpanel"`).
 *
 * @cssprop {<color>} [--glass-tab-view-background] - Fill of the content area. Default: the grouped secondary background (iOS), a quaternary fill (macOS).
 * @cssprop {<length>} [--glass-tab-view-radius=var(--glass-radius-box)] - Corner radius of the content area.
 * @cssprop {<length>} [--glass-tab-view-padding=var(--glass-space-box-padding)] - Space between the edge of the content area and the pane.
 *
 * @cssstate more-contrast - Increase Contrast is on. The content area has an outline and the tab row a border.
 * @cssstate reduced-transparency - Reduce Transparency is on. The macOS fill is opaque.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS. The row is above the box.
 * @cssstate platform-macos - The resolved platform is macOS. The row straddles the top edge of the box.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {string} value - The `value` of the selected tab (its index as a string without one). The property is the current value.
 * @attr {'automatic' | 'manual'} activation - `automatic` (default): the selection follows focus. `manual`: the arrow keys only move focus; Space or Enter select.
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: the thumb jumps.
 * @attr {string} motion-state - Motion override of the thumb sliding to another tab (setting).
 * @attr {string} motion-morph - Motion override of the thumb following added or removed tabs (setting).
 */
export class GlassTabView extends GlassElement {
  static tagName = 'glass-tab-view';

  /** @internal The elements the template uses. `define(GlassTabView)` registers them first (G26-e). */
  static dependencies = [GlassSegment];

  /**
   * The tabs and the panes are assigned by hand: a segment to the slot of its tab, a pane to the slot of its panel. Focus is
   * not delegated: a click on the text of a pane must not move the focus to a tab.
   */
  static override shadowRootOptions: ShadowRootInit = {
    ...GlassElement.shadowRootOptions,
    delegatesFocus: false,
    slotAssignment: 'manual',
  };

  static override styles = [segmentedBaseStyles, tabViewStyles];

  /** `state` slides the thumb to the tab that was selected, `morph` is the thumb following tabs that were added or removed. Movement: Reduce Motion makes it jump. */
  static motion: MotionMap = {
    state: { token: 'spring.snappy', interruptible: true, movement: [POSITION] },
    morph: { token: 'spring.smooth', interruptible: true, movement: [POSITION] },
  };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  #observer: MutationObserver | undefined;
  /** The selected tab, as the last reconcile found it. */
  #selected: TabItem | undefined;
  /** The key of the tab that was selected because `value` named it (not one shown as a stand-in), to tell a removed tab from one that has not arrived yet. */
  #lastKey: string | undefined;
  /** Position of that tab among the visible tabs. */
  #lastPosition = 0;
  /** The position the thumb is heading for or resting at. `undefined` until the first render, -1 while there is no selection. */
  #target: number | undefined;
  /** The keys of the tabs at the last render, to tell a structure change from a selection change. */
  #signature = '';
  /** The focus was in the pane that the last change hid: the selected tab takes it after the render. */
  #refocus = false;
  /** The tab element each drawn button and panel stands for (the id numbers shift when tabs come and go). */
  readonly #owners = new WeakMap<Element, HTMLElement>();

  constructor() {
    super();
    // Names the row of tabs from `aria-label` and `aria-labelledby` of the host, like the tab bar does for its tablist.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('.base'));
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** The `value` of the selected tab (its index as a string when it has none). Setting it selects that tab without an event; a value that matches no tab waits for its tab. Without a choice the first enabled tab is selected. */
  @property()
  accessor value = '';

  /** `automatic` (default): the selection follows focus. `manual`: the arrow keys only move focus, and Space or Enter select. */
  @property({ reflect: true })
  accessor activation: GlassTabViewActivation = 'automatic';

  // --- the tabs and the panes ---

  /** The visible tabs in order, each with its pane. Read from the attributes, so a segment that is not upgraded yet counts too. */
  #items(): TabItem[] {
    const all = Array.from(this.children).filter((child): child is HTMLElement => child.localName === 'glass-segment');
    const panes = Array.from(this.children).filter((child): child is HTMLElement => child.getAttribute('slot') === 'panel');
    const items: TabItem[] = [];
    all.forEach((element, index) => {
      if (element.hasAttribute('hidden')) return;
      const value = element.getAttribute('value');
      const label = element.getAttribute('label')?.trim();
      items.push({
        element,
        index,
        key: value ? value : String(index),
        label: label ? label : null,
        disabled: element.hasAttribute('disabled'),
        pane: panes[index],
      });
    });
    return items;
  }

  get #tablist(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.base') ?? null;
  }

  #buttons(): HTMLButtonElement[] {
    return Array.from((this.renderRoot as ParentNode | undefined)?.querySelectorAll<HTMLButtonElement>('button.segment') ?? []);
  }

  /**
   * Keeps exactly one enabled tab selected. Fires no event. A `value` that names an enabled tab wins. A `value` that names a
   * disabled tab, or a tab that was there and is gone, hands the selection to the next enabled tab and `value` follows. A
   * `value` that matches nothing yet is kept and the first enabled tab stands in for it.
   */
  #reconcile(): void {
    const items = this.#items();
    const value = this.value ?? '';
    let chosen = value === '' ? undefined : items.find((item) => item.key === value && !item.disabled);
    let keep = false;
    if (chosen) {
      this.#lastKey = chosen.key;
      this.#lastPosition = items.indexOf(chosen);
    } else {
      const named = items.find((item) => item.key === value);
      const gone = !named && value !== '' && value === this.#lastKey;
      // A value nobody has yet: the first enabled tab shows, `value` is kept.
      keep = value !== '' && !named && !gone;
      const from = named ? items.indexOf(named) + 1 : gone ? this.#lastPosition : 0;
      for (let i = 0; i < items.length && !chosen; i++) {
        const candidate = items[(from + i) % items.length]!;
        if (!candidate.disabled) chosen = candidate;
      }
      if (!keep) {
        this.#lastKey = chosen?.key;
        if (chosen) this.#lastPosition = items.indexOf(chosen);
        if (chosen && this.value !== chosen.key) this.value = chosen.key;
      }
    }
    this.#selected = chosen;
  }

  /** The user selects a tab: the selection changes, then `input` and `change` fire, once. Nothing happens when it is already selected or disabled. */
  #commit(position: number): void {
    const item = this.#items()[position];
    if (!item || item.disabled || item === this.#selected || item.element === this.#selected?.element) return;
    this.value = item.key;
    this.#reconcile();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** The tab button that takes the focus from outside: the selected one. */
  override focus(options?: FocusOptions): void {
    const buttons = this.#buttons();
    const target = buttons.find((button) => button.getAttribute('aria-selected') === 'true') ?? buttons.find((button) => !button.disabled);
    if (target) target.focus(options);
    else super.focus(options);
  }

  // --- keys and clicks ---

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isComposing(event)) return;
    const action = navigationAction(event, 'horizontal', resolveDirection(this));
    if (action !== 'previous' && action !== 'next' && action !== 'first' && action !== 'last') return;
    const buttons = this.#buttons();
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    if (from < 0) return;
    event.preventDefault();
    const enabled = buttons.filter((button) => !button.disabled);
    if (enabled.length === 0) return;
    const at = enabled.indexOf(buttons[from]!);
    const target =
      action === 'first' ? enabled[0]! : action === 'last' ? enabled[enabled.length - 1]! : enabled[(at + (action === 'next' ? 1 : -1) + enabled.length) % enabled.length]!;
    target.focus();
    if (this.activation !== 'manual') this.#commit(Number(target.dataset.position));
  };

  // --- life cycle ---

  override connectedCallback(): void {
    // Before `super`: the first render reads the children, and the ones that arrive later are seen from here on.
    this.#observe();
    super.connectedCallback();
    // Changes made while it was out of the DOM were not seen by the observer: draw again.
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observer = undefined;
    this.#refocus = false;
    // A thumb cut off half way must not stay there: back to the tab `value` stands for.
    const base = this.#tablist;
    const position = this.#position();
    this.#target = position;
    if (base && position >= 0) this.#motion.track({ [POSITION]: position }, { target: base });
  }

  /** Watches the child list and the attributes of the segments. A change draws again; a change inside a pane does not. */
  #observe(): void {
    this.#observer?.disconnect();
    this.#observer = new MutationObserver((records) => {
      const relevant = records.some((record) => {
        const target = record.target;
        if (record.type === 'attributes') return target === this || target.parentNode === this;
        if (record.type === 'childList') return target === this || (target.parentNode === this && (target as Element).localName === 'glass-segment');
        // Text of a segment: the hidden copy that sizes the column is drawn again.
        return (target.parentNode as Element | null)?.localName === 'glass-segment' && target.parentNode?.parentNode === this;
      });
      if (relevant) this.requestUpdate();
    });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'disabled', 'label', 'hidden', 'slot'] });
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('activation') && this.activation != null && !ACTIVATIONS.includes(this.activation)) {
      devWarn(`Invalid activation "${this.activation}" on <glass-tab-view>. It works as "automatic".`);
    }
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
    this.#reconcile();
    // The focus is on something this change hides, disables or removes: the selected tab takes it after the render.
    if (this.#selected && this.#focusLost()) this.#refocus = true;
  }

  /**
   * True when the focus is on a part that the render is about to hide, disable or remove: a pane or the panel around it that is
   * no longer selected, or a tab that is now disabled, hidden or gone. A focus that stays valid is left alone.
   */
  #focusLost(): boolean {
    const selected = this.#selected;
    const items = this.#items();
    const active = (this.renderRoot as ShadowRoot | undefined)?.activeElement ?? null;
    const match = active?.id.match(/^(tab|panel)-(\d+)$/);
    if (active && match) {
      // The part is found by the tab it was drawn for: the numbers in the ids move when a tab comes or goes, the element does not.
      const owner = this.#owners.get(active);
      const item = items.find((candidate) => candidate.element === owner);
      return match[1] === 'tab' ? !item || item.disabled : !item || item.element !== selected?.element;
    }
    const panes = Array.from(this.children).filter((child) => child.getAttribute('slot') === 'panel');
    const focused = panes.find((pane) => pane.matches(':focus-within'));
    if (!focused) return false;
    const owner = items.find((candidate) => candidate.pane === focused);
    return !owner || owner.element !== selected?.element;
  }

  /** The position of the selected tab among the visible ones, or -1. */
  #position(): number {
    const selected = this.#selected;
    return selected ? this.#items().findIndex((item) => item.element === selected.element) : -1;
  }

  protected override render(): TemplateResult {
    const items = this.#items();
    const selected = this.#selected;
    const selectedPosition = selected ? items.findIndex((item) => item.element === selected.element) : -1;
    return html`<div class="view"
      ><div class="base" part="base" role="tablist" aria-orientation="horizontal" @keydown=${this.#onKeyDown}
        >${selected ? html`<span class="thumb" part="thumb" aria-hidden="true"><span class="fill"></span></span>` : null}${repeat(
          items,
          (item) => item.element,
          (item, position) => {
            const isSelected = position === selectedPosition;
            const separator = position > 0 && position !== selectedPosition && position - 1 !== selectedPosition;
            return html`<button
              class="segment${isSelected ? ' selected' : ''}${separator ? ' separator' : ''}${item.disabled ? ' disabled' : ''}"
              part="tab"
              type="button"
              role="tab"
              id="tab-${item.index}"
              data-position=${position}
              aria-selected=${isSelected ? 'true' : 'false'}
              aria-controls="panel-${item.index}"
              aria-label=${ifDefined(item.label ?? undefined)}
              tabindex=${isSelected ? '0' : '-1'}
              ?disabled=${item.disabled}
              @click=${() => this.#commit(position)}
              ><slot ${ref((slot) => this.#assign(slot, item.element, item.element))}></slot
              ><span class="sizer" aria-hidden="true">${item.element.textContent?.trim() ?? ''}</span></button
            >`;
          },
        )}</div
      ><div class="box" part="box"
        >${repeat(
          items,
          (item) => item.element,
          (item, position) =>
            html`<div
              class="panel"
              part="panel"
              role="tabpanel"
              id="panel-${item.index}"
              aria-labelledby="tab-${item.index}"
              tabindex="0"
              ?hidden=${position !== selectedPosition}
              ><slot ${ref((slot) => this.#assign(slot, item.pane, item.element))}></slot
            ></div>`,
        )}</div
    ></div>`;
  }

  /** Puts one element (or none) in a slot: a tab's segment, a panel's pane. */
  #assign(slot: Element | undefined, element: HTMLElement | undefined, owner: HTMLElement): void {
    const target = slot as HTMLSlotElement | undefined;
    if (!target) return;
    if (target.parentElement) this.#owners.set(target.parentElement, owner);
    if (element) {
      if (target.assignedNodes()[0] !== element) target.assign(element);
    } else if (target.assignedNodes().length > 0) {
      target.assign();
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#placeThumb();
    if (this.#refocus) {
      this.#refocus = false;
      this.focus();
    }
  }

  // --- the thumb ---

  /** Moves the thumb to the selected tab: a jump at the first render, a `state` or `morph` animation after that. */
  #placeThumb(): void {
    const base = this.#tablist;
    if (!base) return;
    const items = this.#items();
    // The number of tabs, for the width of the thumb. Set here and not in the template: a `style` attribute of the template would wipe the motion channel written on the same element.
    base.style.setProperty('--_count', String(Math.max(1, items.length)));
    const position = this.#position();
    const signature = items.map((item) => item.key).join('\n');
    const structure = signature !== this.#signature;
    this.#signature = signature;
    if (position === this.#target) return;
    const before = this.#target ?? -1;
    this.#target = position;
    if (position < 0) return;
    if (before < 0) this.#motion.track({ [POSITION]: position }, { target: base });
    else void this.#motion.run(structure ? 'morph' : 'state', { [POSITION]: position }, { target: base });
  }
}
