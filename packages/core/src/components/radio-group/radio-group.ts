import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassElement } from '../../glass-element';
import { isComposing, navigationAction, type GlassOrientation } from '../../interaction/key-map';
import { RovingFocusController } from '../../interaction/roving-focus';
import { resolveDirection } from '../../locale/resolve';
import { GlassRadio } from '../radio/radio';
import { radioGroupStyles } from './radio-group.styles';

/**
 * A group of radios in a `<fieldset role="radiogroup">` with a legend (S07, C1-09).
 *
 * The radios are the slotted `glass-radio` children. The group is a plain container: it is not a form value of its own, so the
 * radios submit their own `value` like native radios (S07-d). It passes `name`, `disabled` and `required` down to its radios
 * (a radio's own attribute wins, and the group takes back only what it set), and exposes `value`: the `value` of the checked
 * radio, or an empty string. Setting `value` checks the radio with that value, or none.
 *
 * Keyboard (APG Radio group): one Tab stop (the checked radio, else the first). The arrow keys move focus to the next or
 * previous enabled radio and check it, wrapping at the ends. In right-to-left text Left and Right swap. Disabled radios are skipped.
 * The group fires no event of its own: the native `input` and `change` of the radios bubble through it, so a listener on the
 * group hears them. `event.target` is the radio; read the group's `value` for the new value.
 *
 * The legend comes from the `label` slot or the `label` attribute. `orientation` only lays the radios out in a column
 * (`vertical`, default) or a row (`horizontal`); every arrow key works in both.
 *
 * @example
 * // <glass-radio-group name="size" label="Size"><glass-radio value="s">Small</glass-radio><glass-radio value="m" checked>Medium</glass-radio></glass-radio-group>
 *
 * @tagname glass-radio-group
 *
 * @fires input - The user checked a radio of the group. Native event of the radio, composed, bubbling through the group.
 * @fires change - The user committed the check. Native event, dispatched again on the radio's host, bubbling through the group.
 *
 * @slot - The `glass-radio` elements.
 * @slot label - The legend. A `label` attribute is the fallback.
 *
 * @csspart base - The `<fieldset>`.
 * @csspart legend - The `<legend>`. It is hidden while there is no label.
 * @csspart items - The box that lays the radios out.
 * @cssstate disabled - The group is disabled.
 * @cssstate horizontal - The radios are laid out in a row.
 *
 * @attr {string} name - Name given to the radios that have none. The radios submit, not the group.
 * @attr {string} label - The legend text, when the `label` slot is empty.
 * @attr {boolean} disabled - Disables the radios of the group.
 * @attr {boolean} required - One radio of the group must be checked for the form to be valid.
 * @attr {'vertical' | 'horizontal'} orientation - Layout of the radios. Default `vertical`.
 */
export class GlassRadioGroup extends GlassElement {
  static tagName = 'glass-radio-group';

  static override styles = [radioGroupStyles];

  /** The legend text, when the `label` slot is empty. */
  @property({ reflect: true })
  accessor label = '';

  /** Name given to the radios that have none. */
  @property({ reflect: true })
  accessor name = '';

  /** Disables the radios of the group. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** One radio of the group must be checked for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** Layout of the radios: a column (`vertical`) or a row (`horizontal`). Every arrow key moves between radios in both. */
  @property({ reflect: true })
  accessor orientation: Extract<GlassOrientation, 'vertical' | 'horizontal'> = 'vertical';

  /** True while the `label` slot holds something, so the legend shows. */
  #hasLabelSlot = false;

  /** Roving focus over the inputs of the enabled radios. The group handles the keys itself, because a move also checks the radio. */
  readonly #roving = new RovingFocusController(this, {
    items: () => this.#radios().flatMap((radio) => (radio.inputElement ? [radio.inputElement] : [])),
    orientation: 'both',
    wrap: true,
    handleKeys: false,
  });

  /** What the group wrote into each radio, so it takes back only that. */
  readonly #names = new WeakMap<GlassRadio, string>();
  readonly #disabled = new WeakSet<GlassRadio>();
  readonly #required = new WeakSet<GlassRadio>();

  /** A `value` set before the radios are there. */
  #pending: string | null = null;

  constructor() {
    super();
    // A `value` set before `define()` is an own property that hides the accessor: move it into our state.
    if (Object.hasOwn(this, 'value')) {
      const early = (this as { value?: unknown }).value;
      delete (this as { value?: unknown }).value;
      this.#pending = early == null ? '' : String(early);
    }
    this.addEventListener('keydown', this.#onKeyDown);
  }

  /**
   * @internal Called by a radio when it connects to this group (it was added, moved here, or upgraded after the group), so it takes
   * what the group passes. A radio that is not defined yet is a plain element: it is adopted once it is upgraded and connects.
   */
  adopt(): void {
    this.#pass();
    // A `value` set before the radios were defined waits until the radio it names is there (a radio upgraded earlier may not be it).
    if (this.#pending !== null && this.#radios().some((radio) => radio.value === this.#pending)) this.value = this.#pending;
  }

  /** @internal Called by a radio whose `checked` changed after its first render: a `value` still waiting for its radio is dropped. */
  selectionChanged(): void {
    this.#pending = null;
  }

  /** @internal Called by a radio that leaves this group (removed, or moved to another one): it gets back what the group passed. */
  release(radio: GlassRadio): void {
    // The roving focus of this group left `tabindex="-1"` on the input: outside the group the radio is a Tab stop again.
    radio.inputElement?.removeAttribute('tabindex');
    if (this.#names.has(radio)) {
      if (radio.name === this.#names.get(radio)) radio.name = '';
      this.#names.delete(radio);
    }
    if (this.#disabled.has(radio)) {
      radio.disabled = false;
      this.#disabled.delete(radio);
    }
    if (this.#required.has(radio)) {
      radio.required = false;
      this.#required.delete(radio);
    }
  }

  /** The `value` of the checked radio, or an empty string while none is checked. */
  get value(): string {
    return this.#radios().find((radio) => radio.checked)?.value ?? '';
  }

  set value(next: string) {
    const value = next == null ? '' : String(next);
    const radios = this.#radios();
    // No radios yet (parsing, or the framework sets the value first): wait for them.
    if (radios.length === 0) {
      this.#pending = value;
      return;
    }
    this.#pending = null;
    const hit = radios.find((radio) => radio.value === value);
    for (const radio of radios) if (radio !== hit) radio.checked = false;
    if (hit) hit.checked = true;
    this.#roving.sync();
  }

  protected override render(): TemplateResult {
    return html`<fieldset
      class="base"
      part="base"
      role="radiogroup"
      ?disabled=${this.disabled}
      aria-required=${ifDefined(this.required ? 'true' : undefined)}
    >
      <legend class="legend" part="legend" ?hidden=${!this.#hasLabelSlot && this.label === ''}>
        <slot name="label" @slotchange=${this.#onLabelSlot}>${this.label === '' ? nothing : this.label}</slot>
      </legend>
      <div class="items" part="items"><slot @slotchange=${this.#onItemsSlot}></slot></div>
    </fieldset>`;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('disabled', this.disabled);
    this.setCustomState('horizontal', this.orientation === 'horizontal');
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#pass();
    this.radioChanged();
  }

  /** @internal Called by a radio when its state, name or disabled state changed, so the Tab stop follows the checked radio. */
  radioChanged(): void {
    const items = this.#radios().flatMap((radio) => (radio.inputElement ? [radio.inputElement] : []));
    const checked = this.#radios().find((radio) => radio.checked)?.inputElement;
    if (checked && !this.#roving.isDisabled(checked)) return this.#roving.setActive(checked);
    // None checked: the first enabled radio is the Tab stop, unless the focus is on one of them (a click on a radio focuses it first).
    const first = items.find((item) => !this.#roving.isDisabled(item));
    if (first && !items.some((item) => item.matches(':focus'))) this.#roving.setActive(first);
    else this.#roving.sync();
  }

  /** The radios that belong to this group (not to a group nested in it), in document order. */
  #radios(): GlassRadio[] {
    return [...this.querySelectorAll(GlassRadio.tagName)].filter(
      (radio): radio is GlassRadio => radio instanceof GlassRadio && radio.closest(GlassRadioGroup.tagName) === this,
    );
  }

  /** Passes `name`, `disabled` and `required` to the radios. A radio's own value wins; the group takes back only what it set (S07-d). */
  #pass(): void {
    for (const radio of this.#radios()) {
      if (this.name) {
        if (!radio.name || this.#names.has(radio)) {
          radio.name = this.name;
          this.#names.set(radio, this.name);
        }
      } else if (this.#names.has(radio)) {
        if (radio.name === this.#names.get(radio)) radio.name = '';
        this.#names.delete(radio);
      }
      if (this.disabled) {
        if (!radio.disabled) {
          radio.disabled = true;
          this.#disabled.add(radio);
        }
      } else if (this.#disabled.has(radio)) {
        radio.disabled = false;
        this.#disabled.delete(radio);
      }
      if (this.required) {
        if (!radio.required) {
          radio.required = true;
          this.#required.add(radio);
        }
      } else if (this.#required.has(radio)) {
        radio.required = false;
        this.#required.delete(radio);
      }
    }
  }

  readonly #onItemsSlot = (): void => {
    this.#pass();
    if (this.#pending !== null) this.value = this.#pending;
    this.radioChanged();
  };

  readonly #onLabelSlot = (event: Event): void => {
    const nodes = (event.target as HTMLSlotElement).assignedNodes({ flatten: true });
    const has = nodes.some((node) => node.nodeType === Node.ELEMENT_NODE || (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== ''));
    if (has === this.#hasLabelSlot) return;
    this.#hasLabelSlot = has;
    this.requestUpdate();
  };

  /** Arrow keys move focus to the next or previous enabled radio and check it. Right-to-left swaps Left and Right. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isComposing(event)) return;
    const action = navigationAction(event, 'both', resolveDirection(this));
    if (action !== 'previous' && action !== 'next') return;
    if (!this.#roving.itemFromEvent(event)) return;
    event.preventDefault();
    // The click checks the radio the native way: the native `input` and `change` fire from it.
    this.#roving.move(action)?.click();
  };
}
