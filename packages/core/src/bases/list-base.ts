import { html, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { GlassElement, type GlassPlatform } from '../glass-element';
import { ListboxController } from '../interaction/listbox';
import { FormAssociatedMixin, type GlassFormValue } from '../mixins/form-associated';
import { GlassRowBase, registerRowOwner, type GlassRowOwner } from './row-base';

/** The list style. `automatic` is `inset-grouped` on iOS and `plain` on macOS (S13). */
export type GlassListVariant = 'automatic' | 'plain' | 'grouped' | 'inset-grouped';

/** How many rows can be selected. */
export type GlassListSelection = 'none' | 'single' | 'multiple';

const VARIANTS: readonly GlassListVariant[] = ['automatic', 'plain', 'grouped', 'inset-grouped'];

/** The message of `valueMissing`, like the one a native `<select required>` shows. */
const REQUIRED_MESSAGE = 'Please select an item in the list.';

/** The attribute the listbox controller keeps on every option. */
const SELECTED_ATTRIBUTE = 'aria-selected';

/**
 * Base class of the lists (B5): the list style, the rows, the selection, the keyboard and the form value. It is
 * abstract and has no tag.
 *
 * The rows (and the sections that hold rows) are light DOM children, so the list cannot be a real `<ul>` or `<select>`:
 * a custom element cannot be the parent of native `<li>` or `<option>` elements it lays out through slots. The roles come
 * from `ElementInternals` instead. A list without selection is a `list` of `listitem` rows. A selectable list is a
 * `listbox` of `option` rows (`aria-multiselectable` for `multiple`), with the keyboard and pointer of the WAI-ARIA
 * listbox pattern on top of {@link ListboxController}: roving tabindex, arrows, Home and End, PageUp and PageDown,
 * typeahead, Space and Enter select; with `multiple` Space toggles, Shift with an arrow extends, Control or Command
 * with A selects all, and a click with Control, Command or Shift toggles or extends. Moving focus does not select.
 *
 * A user change fires native `input` and then `change`, once per action. Setting the selection from code fires
 * nothing. The list does not scroll: put it in a `glass-scroll-view`.
 *
 * With a `name` a selectable list is a form control (D: Q19): it submits one entry per selected row (the `value` of the
 * row), a form reset goes back to the selection the rows had when they connected, `required` makes an empty selection
 * invalid (`valueMissing`), and the selection is restored with the form state. `value` is the value of the first selected
 * row (empty when none); `selectedValues` is the list of all of them.
 *
 * Long lists stay responsive: rows skip layout and paint while off screen, the rows are found once and found again only
 * when the children change (one microtask), and every action costs one pass over the rows.
 *
 * @cssstate variant-plain - The resolved list style is plain.
 * @cssstate variant-grouped - The resolved list style is grouped.
 * @cssstate variant-inset-grouped - The resolved list style is inset grouped.
 * @cssstate grouped - The list style is grouped or inset grouped.
 * @cssstate boxed - Sections are drawn as rounded boxes with a margin: inset grouped, and grouped on macOS.
 * @cssstate selectable - The list has a selection (`single` or `multiple`).
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). Lines are stronger.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). Lines are stronger.
 *
 * @slot - The rows and the sections.
 *
 * @cssprop {<text-transform>} [--glass-list-header-text-transform=uppercase] - Text transform of the section headers of a grouped list on iOS.
 *
 * @fires input - The user changed the selection. Native event, composed. Not fired when code sets the selection.
 * @fires change - The user committed a change of the selection. Native event. Not fired when code sets the selection.
 */
export abstract class GlassListBase extends FormAssociatedMixin(GlassElement) implements GlassRowOwner {
  /** The tag of the rows, so the list can find them. */
  protected abstract get rowTagName(): string;

  /** The tag of the sections, so the list can tell them its platform changed. */
  protected abstract get sectionTagName(): string;

  /** The list style: `automatic` (inset grouped on iOS, plain on macOS), `plain`, `grouped` or `inset-grouped`. Appearance only (P16). */
  @property({ reflect: true })
  accessor variant: GlassListVariant = 'automatic';

  /** How many rows can be selected: `none` (a plain list), `single` or `multiple`. */
  @property({ reflect: true })
  accessor selection: GlassListSelection = 'none';

  /** A selectable list needs a selected row for the form to be valid (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  readonly #preferences = new GlassPreferencesController(this);
  readonly #observer = new MutationObserver(() => this.#queueRefresh());
  readonly #known = new WeakSet<GlassRowBase>();
  /** The rows the list has taken in: they know their list and their `selected` is part of the selection. */
  readonly #adopted = new WeakSet<GlassRowBase>();
  #rows: GlassRowBase[] = [];
  #fresh: GlassRowBase[] = [];
  #dirty = true;
  #refreshQueued = false;
  #settled = false;
  /** True while the list writes `value` itself (the mirror of the selection), so it is not read as a request to select. */
  #applying = false;
  #customMessage = '';
  #platform: GlassPlatform | undefined;
  #separatorStates = false;

  readonly #listbox = new ListboxController(this, {
    items: () => (this.selection === 'none' ? [] : this.#currentRows()),
    multiple: () => this.selection === 'multiple',
    // Single selection follows focus (P19: NSTableView, Finder); multiple does not.
    selectionFollowsFocus: () => this.selection === 'single',
    isDisabled: (item) => (item as GlassRowBase).disabled || this.formDisabled,
    onSelectionChange: () => this.#selectionChanged(),
    // The detail button of a row is a button of its own: its click is not a selection click.
    ignoreClick: (event) => event.composedPath().some((node) => node instanceof HTMLButtonElement && node.classList.contains('detail')),
  });

  constructor() {
    super();
    registerRowOwner(this);
  }

  /** The list style in use: `automatic` resolved by the platform. */
  get resolvedVariant(): Exclude<GlassListVariant, 'automatic'> {
    const variant = VARIANTS.includes(this.variant) ? this.variant : 'automatic';
    if (variant !== 'automatic') return variant;
    return this.resolvedPlatform === 'ios' ? 'inset-grouped' : 'plain';
  }

  /** True when the rows can be selected. */
  get rowsSelectable(): boolean {
    return this.selection !== 'none';
  }

  /** True once the list has shown its first rows. */
  get rowsSettled(): boolean {
    return this.#settled;
  }

  // `value` comes from the form mixin: the list mirrors the first selected value into it, and reads a `value` set from
  // code as a request to select that row (see `requestUpdate`).

  /** The values of the selected rows, in list order. Setting it selects the rows with these values; no event is fired. */
  get selectedValues(): string[] {
    return this.#currentRows().filter((row) => this.#isSelected(row)).map((row) => row.itemValue);
  }

  set selectedValues(values: readonly string[]) {
    this.#selectValues(values);
  }

  /** The rows of this list, in order. Rows of a nested list are not included. */
  get rows(): readonly GlassRowBase[] {
    return this.#currentRows();
  }

  /** A row changed `selected` from code or markup: the list keeps the selection in step. */
  rowSelectedChanged(row: GlassRowBase): void {
    // A row the list has not taken in yet is read when it is (its `selected` is its first state, not a change).
    if (this.selection === 'none' || !this.#adopted.has(row)) return;
    const on = row.selected;
    if (on === this.#isSelected(row)) return;
    if (on && this.selection === 'single') {
      for (const other of this.#currentRows()) {
        if (other === row || !(other.selected || this.#isSelected(other))) continue;
        other.selected = false;
        other.setAttribute(SELECTED_ATTRIBUTE, 'false');
      }
    }
    row.setAttribute(SELECTED_ATTRIBUTE, String(on));
    this.#afterSelectionChange();
  }

  /** A row connected (or was upgraded): the list looks for its rows again. */
  rowConnected(): void {
    this.#queueRefresh();
  }

  override setCustomValidity(message: string): void {
    this.#customMessage = message;
    super.setCustomValidity(message);
    this.#applyValidity();
  }

  /** Called by the browser on `form.reset()`: back to the selection the rows had when they connected. */
  override formResetCallback(): void {
    this.#applying = true;
    try {
      super.formResetCallback();
    } finally {
      this.#applying = false;
    }
    if (this.selection === 'none') return;
    const rows = this.#currentRows();
    let defaults = rows.filter((row) => row.defaultSelected);
    // The `value` attribute is the default when no row says so.
    if (defaults.length === 0 && this.defaultValue !== '') defaults = rows.filter((row) => row.itemValue === this.defaultValue);
    this.#listbox.select(defaults);
  }

  /** Called by the browser when it restores the form state (history navigation, autofill): the selected values. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // Not `super`: it would write the state into `value`.
    if (typeof state !== 'string') return;
    try {
      const values: unknown = JSON.parse(state);
      if (Array.isArray(values)) this.#selectValues(values.filter((value): value is string => typeof value === 'string'));
    } catch {
      // A state this list did not write: nothing to restore.
    }
  }

  /** One entry per selected row, under the `name` of the list. */
  protected override formValue(): GlassFormValue {
    if (!this.name || this.selection === 'none') return null;
    const data = new FormData();
    for (const value of this.selectedValues) data.append(this.name, value);
    return data;
  }

  protected override formState(): GlassFormValue {
    return JSON.stringify(this.selectedValues);
  }

  protected override syncFormState(): void {
    super.syncFormState();
    this.#applyValidity();
  }

  /**
   * Reads `value` set from code as a request to select that row, and keeps the validity in step with `required` and
   * `disabled`. Lit calls this for every property change.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not before the first render: the private fields do not exist yet.
    if (!this.hasUpdated) return;
    if (name === 'value' && !this.#applying) this.#selectValues(this.value === '' ? [] : [this.value]);
    else if (name === 'disabled' || name === 'required') this.#applyValidity();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#observer.observe(this, { childList: true, subtree: true });
    this.#dirty = true;
    this.#refresh();
  }

  override disconnectedCallback(): void {
    this.#observer.disconnect();
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!VARIANTS.includes(this.variant)) {
      devWarn(`Invalid variant "${this.variant}" on <${this.localName}>. It is drawn as "automatic".`);
    }
    const variant = this.resolvedVariant;
    for (const name of ['plain', 'grouped', 'inset-grouped'] as const) this.setCustomState(`variant-${name}`, variant === name);
    this.setCustomState('grouped', variant !== 'plain');
    this.setCustomState('boxed', variant === 'inset-grouped' || (variant === 'grouped' && this.resolvedPlatform === 'macos'));
    this.setCustomState('selectable', this.selection !== 'none');
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
    const selectable = this.selection !== 'none';
    this.internals.role = selectable ? 'listbox' : 'list';
    this.internals.ariaMultiSelectable = this.selection === 'multiple' ? 'true' : null;
    this.internals.ariaRequired = selectable && this.required ? 'true' : null;
    // A disabled list (or a disabled fieldset around it) is announced as disabled; axe also skips the dimmed text inside it.
    this.internals.ariaDisabled = this.formDisabled ? 'true' : null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('selection') && changed.get('selection') !== undefined) this.#selectionModeChanged();
    // Rows and sections without their own `platform` follow the list: tell them when it changed.
    const platform = this.resolvedPlatform;
    if (this.#platform !== undefined && this.#platform !== platform) {
      for (const row of this.#currentRows()) row.requestUpdate();
      for (const section of this.querySelectorAll<GlassElement>(this.sectionTagName)) section.requestUpdate();
      this.#updateSeparators();
    }
    this.#platform = platform;
    this.#applyValidity();
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }

  /** The rows, found again only when the children changed. */
  #currentRows(): GlassRowBase[] {
    // Changes the observer has not reported yet (a row appended a moment ago) count now.
    if (this.#observer.takeRecords().length > 0) {
      this.#dirty = true;
      this.#queueRefresh();
    }
    if (this.#dirty) this.#recompute();
    return this.#rows;
  }

  #recompute(): void {
    const rows: GlassRowBase[] = [];
    for (const element of this.querySelectorAll(this.rowTagName)) {
      // A row of a nested list belongs to that list. A row that is not upgraded yet counts when it is.
      if (!(element instanceof GlassRowBase) || element.closest(this.localName) !== this) continue;
      rows.push(element);
      if (!this.#known.has(element)) {
        this.#known.add(element);
        this.#fresh.push(element);
      }
    }
    this.#rows = rows;
    this.#dirty = false;
    if (this.#fresh.length > 0) this.#queueRefresh();
  }

  #queueRefresh(): void {
    this.#dirty = true;
    if (this.#refreshQueued) return;
    this.#refreshQueued = true;
    queueMicrotask(() => {
      this.#refreshQueued = false;
      this.#refresh();
    });
  }

  /** The children changed: new rows learn their list, the selection and the form value follow. One pass, in one microtask. */
  #refresh(): void {
    if (!this.isConnected) return;
    const rows = this.#currentRows();
    const fresh = this.#fresh;
    this.#fresh = [];
    const selectable = this.selection !== 'none';
    for (const row of fresh) {
      this.#adopted.add(row);
      row._ownerChanged();
      // A row that says `selected` (or `aria-selected="true"`) is selected, whatever the listbox did to it before.
      if (selectable && (row.selected || this.#isSelected(row))) {
        row.setAttribute(SELECTED_ATTRIBUTE, 'true');
        if (!row.selected) row.selected = true;
      }
    }
    if (selectable) {
      if (this.selection === 'single') this.#keepLastSelected(rows);
      this.#listbox.sync();
    }
    if (rows.length > 0 && !this.#settled) this.#settled = true;
    this.#afterSelectionChange();
  }

  /** A single list keeps the last row that says `selected`, like `SelectionModel`. */
  #keepLastSelected(rows: GlassRowBase[]): void {
    let last: GlassRowBase | undefined;
    for (const row of rows) if (row.selected || this.#isSelected(row)) last = row;
    for (const row of rows) {
      if (row === last || !(row.selected || this.#isSelected(row))) continue;
      row.selected = false;
      row.setAttribute(SELECTED_ATTRIBUTE, 'false');
    }
  }

  /** The selection mode changed: rows take the new role, and the options start or stop being tab stops. */
  #selectionModeChanged(): void {
    const rows = this.#currentRows();
    const selectable = this.selection !== 'none';
    for (const row of rows) {
      if (!selectable) {
        row.removeAttribute('tabindex');
        row.removeAttribute(SELECTED_ATTRIBUTE);
      } else if (row.selected) {
        row.setAttribute(SELECTED_ATTRIBUTE, 'true');
      }
      row._ownerChanged();
    }
    if (selectable && this.selection === 'single') this.#keepLastSelected(rows);
    this.#listbox.sync();
    this.#afterSelectionChange();
  }

  #isSelected(row: GlassRowBase): boolean {
    return row.getAttribute(SELECTED_ATTRIBUTE) === 'true';
  }

  /** The listbox changed the selection (a user action, or `select()`): the rows, `value` and the form follow. */
  #selectionChanged(): void {
    for (const row of this.#rows) {
      const on = this.#isSelected(row);
      if (row.selected !== on) row.selected = on;
    }
    this.#afterSelectionChange();
  }

  /** The selection is what it is now: mirror it into `value`, redraw the lines, send the form value and validity. */
  #afterSelectionChange(): void {
    const first = this.#rows.find((row) => this.#isSelected(row));
    const value = first?.itemValue ?? '';
    if (this.selection !== 'none' && value !== this.value) {
      this.#applying = true;
      try {
        this.value = value;
      } finally {
        this.#applying = false;
      }
    }
    this.#updateSeparators();
    this.syncFormState();
  }

  /** Selects the rows with these values, from code. Fires no event. */
  #selectValues(values: readonly string[]): void {
    if (this.selection === 'none') return;
    const wanted = new Set(values);
    this.#listbox.select(this.#currentRows().filter((row) => wanted.has(row.itemValue)));
  }

  /**
   * macOS: the line under a row is hidden when the next row is selected, because it would sit under the highlight.
   * The row above the highlight and the selected row itself lose their line; the rest are untouched.
   */
  #updateSeparators(): void {
    const active = this.selection !== 'none' && this.resolvedPlatform === 'macos';
    if (!active && !this.#separatorStates) return;
    this.#separatorStates = active;
    const rows = this.#rows;
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]!;
      const next = rows[index + 1];
      row._setSeparatorHidden(active && next !== undefined && next.parentElement === row.parentElement && this.#isSelected(next));
    }
  }

  #applyValidity(): void {
    if (!this.hasUpdated) return;
    const flags: ValidityStateFlags = {};
    let message = '';
    if (this.#customMessage) {
      flags.customError = true;
      message = this.#customMessage;
    }
    if (this.required && this.selection !== 'none' && !this.formDisabled && !this.#rows.some((row) => this.#isSelected(row))) {
      flags.valueMissing = true;
      message ||= REQUIRED_MESSAGE;
    }
    if (flags.customError || flags.valueMissing) this.internals.setValidity(flags, message, this.#rows[0]);
    else this.internals.setValidity({});
  }
}
