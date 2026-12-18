import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassTextInputBase } from '../../bases/text-input-base';
import { devWarn } from '../../config/dev';
import { tablerChevronDown } from '../../icons/tabler.generated';
import { SuggestionListController, suggestionListStyles, type GlassSuggestion, type GlassSuggestionFilter } from '../../interaction/suggestion-list';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';

/** How the list is filtered: by the typed prefix (default), or not at all. */
export type GlassComboBoxFilter = GlassSuggestionFilter;

/**
 * An editable combo box (C2-14): a text field with a list of suggestions that opens under it. It wraps a native
 * `<input type="text">` and is filled, not glass, like the text field (see {@link GlassTextInputBase} for the shared
 * attributes, states, parts and form behaviour). It is custom because no native control has both free text and a styled
 * list: `<input list>` with a `<datalist>` cannot be styled and differs by browser (Q18). The text is the value, so the form
 * value is the text; an option is only a way to fill it.
 *
 * **Choices (S25-b).** The choices are `<option>` children of the element, like a `<datalist>`. Their label is the
 * `label` attribute or the text; a `disabled` option is skipped. Children are not drawn in the page. The list follows
 * changes to the children while it is open. There is no `options` property.
 *
 * **Filter (S25-c).** `filter="prefix"` (default) lists the options whose label starts with the typed text (case and
 * accents ignored; an empty text lists them all). `filter="none"` always lists them all, like NSComboBox.
 *
 * **Keys** (WAI-ARIA editable combobox with list autocomplete; focus stays in the input, the active option is named by
 * `aria-activedescendant`): ArrowDown opens the list on the first option, and moves to the next; ArrowUp opens on the last
 * and moves to the previous; Alt+ArrowDown opens without moving; Alt+ArrowUp closes; Enter accepts the active option;
 * Escape closes the list, and with the list closed clears the text; Tab closes without accepting; Home and End move in
 * the text; typing opens the list when something matches. A click on an option accepts it, a press outside closes the list.
 * The chevron button toggles the list; it is not a Tab stop (the keys do the same). It has no English name: set `toggle-label`.
 *
 * Accepting an option puts its label in the input and fires native `input` then `change`. The list is a popover under
 * the field (never a bottom sheet), drawn on a glass surface.
 *
 * @example
 * // <label for="f">Fruit</label>
 * // <glass-combo-box id="f" name="fruit" toggle-label="Show suggestions"><option>Apple</option><option>Apricot</option></glass-combo-box>
 *
 * @tagname glass-combo-box
 *
 * @csspart chevron-button - The button that opens and closes the list.
 * @csspart chevron-icon - The icon in the chevron button.
 * @csspart suggestions - The popup of the list.
 * @csspart listbox - The listbox inside the popup.
 * @csspart option - One option of the list.
 */
export class GlassComboBox extends GlassTextInputBase {
  static tagName = 'glass-combo-box';

  /** @internal The elements the template uses. `define(GlassComboBox)` registers them first (G26-e). */
  static dependencies = [GlassTablerIcon];

  static override styles: CSSResultGroup = [GlassTextInputBase.styles, suggestionListStyles];

  /** `prefix` (default) lists the options that start with the typed text; `none` always lists them all. */
  @property({ reflect: true })
  accessor filter: GlassComboBoxFilter = 'prefix';

  /** Accessible name of the chevron button. A development build warns once when the button shows without one. */
  @property({ attribute: 'toggle-label' })
  accessor toggleLabel = '';

  #warnedLabel = false;

  readonly #list = new SuggestionListController(this, {
    input: () => this.nativeControl as HTMLInputElement | null,
    anchor: () => this.renderRoot?.querySelector('.field') ?? null,
    filter: () => (this.filter === 'none' ? 'none' : 'prefix'),
    enabled: () => !this.formDisabled && !this.readOnly,
    accept: (suggestion) => this.#accept(suggestion),
    clear: () => this.#setText('', 'deleteContentBackward'),
  });

  protected override get defaultAutocomplete(): string {
    return 'off';
  }

  protected override renderControl(): TemplateResult {
    return this.renderInput('text');
  }

  protected override renderTrailing(): TemplateResult | typeof nothing {
    return html`<button
        type="button"
        class="accessory chevron"
        part="chevron-button"
        tabindex="-1"
        aria-label=${ifDefined(this.toggleLabel || undefined)}
        aria-expanded=${this.#list.isOpen ? 'true' : 'false'}
        ?disabled=${this.formDisabled || this.readOnly}
        @mousedown=${this.#keepFocus}
        @click=${this.#toggle}
      >
        <glass-tabler-icon part="chevron-icon" .icon=${tablerChevronDown}></glass-tabler-icon>
      </button>
      ${this.#list.render()}`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.#warnedLabel && this.toggleLabel === '') {
      this.#warnedLabel = true;
      devWarn('<glass-combo-box> shows a chevron button without a name. Set toggle-label="..." (for example "Show suggestions").');
    }
  }

  /** A press on the button must not take the focus from the input: it would close the list and flash the focus ring. */
  readonly #keepFocus = (event: MouseEvent): void => {
    event.preventDefault();
  };

  readonly #toggle = (): void => {
    this.nativeControl?.focus();
    this.#list.toggle();
  };

  /** Puts a text in the input the way the user would: the control changes, then it fires native `input` and `change`. */
  #setText(text: string, inputType: string): void {
    const control = this.nativeControl as HTMLInputElement | null;
    if (!control || this.composing || control.value === text) return;
    control.value = text;
    control.dispatchEvent(new InputEvent('input', { inputType, bubbles: true, composed: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  }

  #accept(suggestion: GlassSuggestion): void {
    this.#setText(suggestion.label, 'insertReplacementText');
    const control = this.nativeControl as HTMLInputElement | null;
    control?.setSelectionRange(control.value.length, control.value.length);
  }
}
