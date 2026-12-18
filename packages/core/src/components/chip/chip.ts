import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassButtonBase, buttonBaseStyles } from '../../bases/button-base';
import { devWarn } from '../../config/dev';
import { tablerX } from '../../icons/tabler.generated';
import { materialTokenStyles } from '../../tokens/material.generated';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { chipStyles } from './chip.styles';

/** The look of a chip: `flat` (default) or `glass`. */
export type GlassChipVariant = 'flat' | 'glass';

const VARIANTS: readonly GlassChipVariant[] = ['flat', 'glass'];

/**
 * A chip (extra component, D: P18): a small gray capsule with a short label, for a tag, a filter or a pick. Apple has
 * no chip, so this one is built from the Apple look of the button: a gray capsule, and when selected an accent fill
 * with a white label (S07-b). It is flat by default; `variant="glass"` is a glass capsule (S07-c).
 *
 * It does three things, each opt-in:
 *
 * - `selectable`: the chip is a toggle (APG Button, toggle). The `selected` attribute is the default state
 *   (`defaultSelected`), the `selected` property is the current state (like a native checkbox). A click, Space or
 *   Enter toggles it and fires the native `input` (bubbles, composed) then `change` (bubbles). Setting `selected` from
 *   code fires nothing. The chip is form-associated: with a `name` it sends `value` (default `on`) while selected;
 *   a form reset goes back to the default, a restore brings back the state. The inner `<button>` has `aria-pressed`.
 *   Without `selectable` the chip is plain text in a capsule and takes no focus.
 * - `removable`: a trailing remove button (a Tabler `x`) that is a second Tab stop after the chip, so a keyboard and
 *   a screen reader reach it. Delete or Backspace on the chip or on the remove button does the same as a click on it.
 *   It only fires `glass-remove`. The chip never removes itself: the app takes it out of the DOM and moves focus (for
 *   example to the next chip), because only the app knows where focus should go. The chip owns no exit motion.
 *   The button is named by `remove-label` (default `Remove`) followed by the label of the chip: "Remove Swift".
 * - a leading `icon` slot.
 *
 * Disabled (own attribute or a disabled `<fieldset>`) turns off the toggle and the remove button.
 *
 * @example
 * // <glass-chip selectable removable name="tag" value="swift">Swift</glass-chip>
 * // chip.addEventListener('glass-remove', () => chip.remove());
 *
 * @tagname glass-chip
 *
 * @fires glass-remove - No native event reports that a user asked to remove an item. Fires (bubbles, composed, not cancelable) from the remove button, and from Delete or Backspace on a removable chip. The chip stays in the page until the app removes it.
 *
 * @slot - The label text.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). In right-to-left text it sits on the right.
 * @csspart surface - The embedded `glass-surface` of the glass look.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @csspart remove - The remove button.
 * @cssstate on - The chip is selectable and selected. Not `pressed`, which is the press of a pointer or key.
 * @cssstate removable - The chip has a remove button.
 * @cssstate selectable - The chip is a toggle.
 * @cssstate variant-flat - The look is flat.
 * @cssstate variant-glass - The look is glass.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @attr {'flat' | 'glass'} variant - The look. Default `flat`.
 * @attr {boolean} selectable - The chip is a toggle.
 * @attr {boolean} selected - The default selected state (needs `selectable`). The `selected` property is the current state.
 * @attr {boolean} removable - Adds the remove button and the Delete and Backspace keys.
 * @attr {string} remove-label - Accessible name of the remove button. Default `Remove`.
 * @attr {string} name - Name of the form entry (needs `selectable`).
 * @attr {string} value - Value sent while selected. Default `on`.
 * @attr {string} glass-level - Glass level of the glass look (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass look (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @cssprop [--glass-color-accent] - Fill of a selected chip.
 */
export class GlassChip extends GlassButtonBase {
  static tagName = 'glass-chip';

  /** @internal The elements the template uses. `define(GlassChip)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassTablerIcon];

  protected static override toggleProperty: string | null = 'selected';

  static override styles: CSSResultGroup = [materialTokenStyles, buttonBaseStyles, chipStyles];

  /** The look: `flat` (default) or `glass`. */
  @property({ reflect: true })
  accessor variant: GlassChipVariant = 'flat';

  /** The chip is a toggle: it can be selected and is form-associated. */
  @property({ type: Boolean, reflect: true })
  accessor selectable = false;

  /** The chip has a remove button, and Delete and Backspace ask for removal. */
  @property({ type: Boolean, reflect: true })
  accessor removable = false;

  /** Accessible name of the remove button, before the label of the chip. Default `Remove`. */
  @property({ attribute: 'remove-label' })
  accessor removeLabel = '';

  /** Default selected state, set by the `selected` attribute. Used until `selected` is set or the user toggles, and after a form reset. */
  // The `selected` attribute is the default and is not written back from `selected`.
  @property({ attribute: 'selected', type: Boolean })
  accessor defaultSelected = false;

  /** Current selected state (only a `selectable` chip can be selected). The default until it is set or the user toggles. Setting it fires no event. */
  get selected(): boolean {
    return this.toggleOn;
  }

  set selected(next: boolean) {
    this.setToggleOn(next);
  }

  protected override get togglable(): boolean {
    return this.selectable;
  }

  protected override get toggleDefault(): boolean {
    return this.defaultSelected;
  }

  #hasIcon = false;

  constructor() {
    super();
    this.addEventListener('keydown', this.#onKeyDown);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncGlassLevelStates();
    if (changed.has('variant') && !VARIANTS.includes(this.variant)) {
      devWarn(`Invalid variant "${this.variant}" on <glass-chip>. It is drawn as "flat".`);
    }
    const look = VARIANTS.includes(this.variant) ? this.variant : 'flat';
    for (const name of VARIANTS) this.setCustomState(`variant-${name}`, name === look);
    this.setCustomState('selectable', this.selectable);
    this.setCustomState('removable', this.removable);
  }

  protected override render(): TemplateResult {
    const glass = this.variant === 'glass';
    const content = html`
      ${glass
        ? html`<glass-surface
            class="surface"
            part="surface"
            radius="capsule"
            ?pressed=${this.isPressed}
            .pressOrigin=${this.pressPoint}
          ></glass-surface>`
        : nothing}
      <span class="fill" part="fill"></span>
      <span class="icon" part="icon" ?hidden=${!this.#hasIcon}
        ><slot name="icon" @slotchange=${this.#onIconSlot}></slot
      ></span>
      <span class="label" part="label" id="label"><slot></slot></span>
    `;
    // A chip that is not selectable is not a control: no button, no Tab stop.
    const base = this.selectable ? this.renderButton(content) : html`<span part="base" class="plain">${content}</span>`;
    return html`${base}${this.removable ? this.#renderRemove() : nothing}`;
  }

  #renderRemove(): TemplateResult {
    // Named "Remove" + the chip's label: the button's own `aria-label` comes first, the label span second.
    return html`<button
      type="button"
      class="remove"
      part="remove"
      id="remove"
      aria-label=${this.removeLabel || 'Remove'}
      aria-labelledby="remove label"
      ?disabled=${this.formDisabled}
      @click=${this.#onRemoveClick}
    >
      <glass-tabler-icon class="remove-icon" aria-hidden="true" .icon=${tablerX}></glass-tabler-icon>
    </button>`;
  }

  readonly #onIconSlot = (event: Event): void => {
    const has = (event.target as HTMLSlotElement).assignedNodes().length > 0;
    if (has === this.#hasIcon) return;
    this.#hasIcon = has;
    this.requestUpdate();
  };

  readonly #onRemoveClick = (): void => {
    this.#requestRemove();
  };

  /** Delete or Backspace on the chip (or its remove button) asks for removal, like the remove button. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (!this.removable || this.blocked || event.defaultPrevented) return;
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    this.#requestRemove();
  };

  #requestRemove(): void {
    if (this.blocked) return;
    this.dispatchEvent(new CustomEvent('glass-remove', { bubbles: true, composed: true, cancelable: false }));
  }
}
