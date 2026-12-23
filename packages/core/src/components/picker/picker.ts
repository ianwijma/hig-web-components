import type { GlassFormValue } from '../../mixins/form-associated';
import { GlassWheelBase, type GlassWheel } from '../../bases/wheel-base';
import { upgradeProperties } from '../../mixins/upgrade-properties';

/** One choice of a wheel, read from an `<option>`. */
interface Choice {
  readonly value: string;
  readonly text: string;
  readonly disabled: boolean;
}

/** The choices of one wheel. */
interface ChoiceList {
  readonly label: string | undefined;
  readonly choices: readonly Choice[];
}

/**
 * Picker with turning wheels (HIG "Pickers"), for a medium list of choices in a known order. For a short list use a pop-up button, for a
 * very long one a list.
 *
 * The choices are child `<option>` elements, as in a native `<select>`: the text (or `label`) is shown, `value` is the value (the text
 * when it is missing), `disabled` greys one out. That gives one wheel. Several wheels side by side are `<optgroup label="...">` elements: each
 * group is a wheel and its `label` names it.
 *
 * ```html
 * <glass-picker name="size" aria-label="Size" value="m">
 *   <option value="s">Small</option>
 *   <option value="m">Medium</option>
 *   <option value="l">Large</option>
 * </glass-picker>
 * ```
 *
 * The value is the one of the row in the middle. Without a `value`, or with one that matches nothing, that is the first choice that is not disabled, like a
 * `<select>`. With several wheels `value` holds the values separated by commas, in the order of the wheels (so an option value may
 * not contain a comma there), `values` is the same as a list, and the form gets one entry per wheel under `name`.
 *
 * The picker has no label of its own: name it with `<label for>`, `aria-label` or `aria-labelledby`.
 *
 * @tagname glass-picker
 * @slot - The `<option>` or `<optgroup>` elements. They are read, not shown.
 */
export class GlassPicker extends GlassWheelBase {
  static tagName = 'glass-picker';

  #lists: readonly ChoiceList[] | null = null;
  #observer: MutationObserver | undefined;

  /** The chosen values, one per wheel. A new array each time. Setting it fires no event. */
  get values(): string[] {
    return this.#rows().map((row, index) => this.#choices()[index]!.choices[row]?.value ?? '');
  }

  set values(list: string[]) {
    this.value = (list ?? []).join(',');
  }

  override connectedCallback(): void {
    this.#observer = new MutationObserver(() => {
      this.#lists = null;
      this.syncFormState();
      this.requestUpdate();
    });
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['value', 'label', 'disabled'],
    });
    this.#lists = null;
    // `values` set before `define()` hides the accessor.
    upgradeProperties(this, ['values']);
    super.connectedCallback();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observer = undefined;
  }

  /** The choices of each wheel. Read once per change of the children. */
  #choices(): readonly ChoiceList[] {
    if (this.#lists) return this.#lists;
    const read = (parent: Element, off: boolean): Choice[] =>
      [...parent.children]
        .filter((child): child is HTMLOptionElement => child.localName === 'option')
        .map((option) => {
          const text = option.getAttribute('label') ?? (option.textContent ?? '').replace(/\s+/g, ' ').trim();
          return { text, value: option.getAttribute('value') ?? text, disabled: off || option.hasAttribute('disabled') };
        });
    const groups = [...this.children].filter((child) => child.localName === 'optgroup');
    const lists: ChoiceList[] =
      groups.length > 0
        ? groups.map((group) => ({ label: group.getAttribute('label') ?? undefined, choices: read(group, group.hasAttribute('disabled')) }))
        : [{ label: undefined, choices: read(this, false) }];
    // Children that are not watched yet (before the first connect) are read again each time.
    if (this.#observer) this.#lists = lists;
    return lists;
  }

  /** The chosen row of each wheel: the one of the value, else the first that can be chosen. */
  #rows(raw = this.value): number[] {
    const lists = this.#choices();
    const parts = lists.length > 1 ? raw.split(',') : [raw];
    return lists.map(({ choices }, index) => {
      const match = choices.findIndex((choice) => choice.value === parts[index]);
      return match >= 0 ? match : Math.max(0, choices.findIndex((choice) => !choice.disabled));
    });
  }

  /** What the wheels show is the value. Without any choice the text is kept, for the choices that may still come. */
  protected override sanitizeValue(raw: string): string {
    const lists = this.#choices();
    if (lists.every((list) => list.choices.length === 0)) return raw;
    return this.#rows(raw)
      .map((row, index) => lists[index]!.choices[row]?.value ?? '')
      .join(',');
  }

  /** One entry, or one per wheel under `name`. Nothing while there is nothing to choose. */
  protected override formValue(): GlassFormValue {
    const lists = this.#choices().filter((list) => list.choices.length > 0);
    if (lists.length === 0) return null;
    if (this.#choices().length === 1) return this.value;
    // `name` is null after the attribute was removed.
    if (!this.name) return null;
    const data = new FormData();
    for (const value of this.values) data.append(this.name, value);
    return data;
  }

  protected override wheels(): readonly GlassWheel[] {
    const rows = this.#rows();
    return this.#choices().map(({ label, choices }, index) => ({
      id: `wheel-${index}`,
      label,
      first: 0,
      last: choices.length - 1,
      selected: rows[index]!,
      text: (row) => choices[row]?.text ?? '',
      disabled: (row) => !!choices[row]?.disabled,
    }));
  }

  protected override selectRow(id: string, row: number): void {
    const wheel = Number(id.slice('wheel-'.length));
    this.values = this.values.map((value, index) => (index === wheel ? (this.#choices()[index]!.choices[row]?.value ?? value) : value));
  }
}
