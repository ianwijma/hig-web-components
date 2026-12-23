import { html, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { GlassElement, type GlassPlatform } from '../glass-element';
import { ListboxController } from '../interaction/listbox';
import { isControl } from '../interaction/inner-control';
import type { RovingFocusController } from '../interaction/roving-focus';
import { FormAssociatedMixin, type GlassFormValue } from '../mixins/form-associated';
import { applySelectionValidity, parseSelectionState } from '../mixins/selection-form';
import { findRowOwner, GlassRowBase, registerRowOwner, rowKindTags, type GlassRowOwner } from './row-base';

/** The list style. `automatic` is `inset-grouped` on iOS and `plain` on macOS (S13). */
export type GlassListVariant = 'automatic' | 'plain' | 'grouped' | 'inset-grouped';

/** How many rows can be selected. */
export type GlassListSelection = 'none' | 'single' | 'multiple';

const VARIANTS: readonly GlassListVariant[] = ['automatic', 'plain', 'grouped', 'inset-grouped'];

/** The attribute the listbox controller keeps on every option. */
const SELECTED_ATTRIBUTE = 'aria-selected';

/**
 * True when the event came from something that is not the row of `list` itself: a control between the target and the row,
 * or a nested list (its rows and controls belong to it). The row and what is outside it do not count.
 */
function fromInsideRow(event: Event, list: Element): boolean {
  for (const node of event.composedPath()) {
    if (node === list) return false;
    if (node instanceof GlassRowBase) {
      // A row of a nested list is not ours: keep walking, the nested list ends the walk.
      if (findRowOwner(node) === list) return false;
      continue;
    }
    if (node instanceof GlassListCore) return true;
    if (node instanceof Element && isControl(node)) return true;
  }
  return false;
}

/**
 * The part of a list that has nothing to do with forms (B5, S37): the list style, the rows, the selection and the keyboard.
 * It is abstract and has no tag. {@link GlassListBase} adds the form value on top of it (`glass-list`); `glass-sidebar` extends
 * it without the form (it is not form-associated: no `name`, no `value`, no reset).
 *
 * A subclass changes what the list is through protected hooks: the role of the container ({@link applyContainerSemantics}),
 * the items the keyboard moves between ({@link listboxItems}) and which of them can be selected ({@link listItemSelectable}),
 * whether the rows can be selected at all ({@link listSelectable}), and what follows a change of the rows ({@link listRefreshed},
 * {@link listChanged}). The form class answers the value hooks ({@link readListValue}, {@link writeListValue}).
 *
 * Everything below describes the list as `glass-list` shows it.
 *
 * The rows (and the sections that hold rows) are light DOM children, so the list cannot be a real `<ul>` or `<select>`:
 * a custom element cannot be the parent of native `<li>` or `<option>` elements it lays out through slots. The roles come
 * from `ElementInternals` instead. A list without selection is a `list` of `listitem` rows. A selectable list is a
 * `listbox` of `option` rows (`aria-multiselectable` for `multiple`), with the keyboard and pointer of the WAI-ARIA
 * listbox pattern on top of {@link ListboxController}: roving tabindex, arrows, Home and End, PageUp and PageDown,
 * typeahead, Space and Enter select; with `multiple` Space toggles, Shift with an arrow extends, Control or Command
 * with A selects all, and a click with Control, Command or Shift toggles or extends. In a `single` list moving focus
 * selects (S13-e, like a macOS table): an arrow, Home, End, PageUp, PageDown or typeahead selects the row it lands on.
 * In a `multiple` list moving focus does not select.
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
export abstract class GlassListCore extends GlassElement implements GlassRowOwner {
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

  readonly #preferences = new GlassPreferencesController(this);
  readonly #observer = new MutationObserver(() => this.#queueRefresh());
  readonly #known = new WeakSet<GlassRowBase>();
  /** The rows the list has taken in: they know their list and their `selected` is part of the selection. */
  readonly #adopted = new WeakSet<GlassRowBase>();
  #rows: GlassRowBase[] = [];
  /**
   * Every row of the list in order, also the rows that are no options (a form row, S14-u). The list lays them out (platform, last
   * visible row), but they are not in `rows`, the value, the selection or the keyboard. Without such rows it holds the same rows as `#rows`.
   */
  #all: GlassRowBase[] = [];
  #fresh: GlassRowBase[] = [];
  #dirty = true;
  #refreshQueued = false;
  #settled = false;
  /** True while the list writes `value` itself (the mirror of the selection), so it is not read as a request to select. */
  #applying = false;
  /**
   * A `value` (the attribute, or a property set before the upgrade or before the rows exist) that waits for its row. It is
   * applied once rows are known, including rows added later in the same task, and until then `value` is left as it is.
   */
  #pendingValue: string | null = null;
  /** `selectedValues` set from code that waits for its rows, the same way. It wins over `#pendingValue`. */
  #pendingValues: string[] | null = null;
  /** The value that was applied from `#pendingValue`: a form reset goes back to it, when no row says `selected`. */
  #initialValue: string | null = null;
  #platform: GlassPlatform | undefined;
  #separatorStates = false;

  readonly #listbox = new ListboxController(this, {
    items: () => this.listboxItems(this.#currentRows()),
    multiple: () => this.selection === 'multiple',
    // Single selection follows focus (P19: NSTableView, Finder); multiple does not.
    selectionFollowsFocus: () => this.listSelectionFollowsFocus,
    isDisabled: (item) => this.listItemDisabled(item),
    isSelectable: (item) => this.listItemSelectable(item),
    onSelectionChange: () => this.#selectionChanged(),
    ignoreClick: (event) => this.ignoreListClick(event),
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
    return this.listSelectable;
  }

  // --- Hooks of a subclass (S37). The defaults are the ones of `glass-list`. ---

  /** True when the rows are selected by the user. A subclass can say no for a mode (the sidebar of links). Default: `selection` is not `none`. */
  protected get listSelectable(): boolean {
    return this.selection !== 'none';
  }

  /** True when moving focus selects the focused row (P19: NSTableView, Finder). A subclass can say no for a moment (a keyboard drag). Default: `selection` is `single`. */
  protected get listSelectionFollowsFocus(): boolean {
    return this.selection === 'single' || this._followsFocus;
  }

  /** @internal Set by a column view: the selection of a `multiple` list follows the focus too, as in a column of the Finder. */
  _followsFocus = false;

  /** True while the list is disabled (it is a form control and a fieldset or `disabled` says so). Default: never. */
  protected get listFormDisabled(): boolean {
    return false;
  }

  /** True when a selected row is required (the form says so). Default: never. */
  protected get listRequired(): boolean {
    return false;
  }

  /** The `value` of the list: the first selected value. A list without a form has none. */
  protected readListValue(): string {
    return '';
  }

  /** Writes the mirror of the selection into `value`. A list without a form has none. */
  protected writeListValue(_value: string): void {}

  /** The default `value` (the attribute). A list without a form has none. */
  protected get listDefaultValue(): string {
    return '';
  }

  /**
   * The items the keyboard moves between, in order, from the rows of the list. Default: the rows of a selectable list, none for a
   * list without selection. A tree adds its group headers.
   */
  protected listboxItems(rows: readonly GlassRowBase[]): HTMLElement[] {
    return this.listSelectable ? [...rows] : [];
  }

  /** False for an item of {@link listboxItems} that takes focus but is never selected (a group header). Default: true. */
  protected listItemSelectable(_item: HTMLElement): boolean {
    return true;
  }

  /** True for an item the keyboard skips and the user cannot select. Default: a disabled row, or every row of a disabled list. A tree adds the items that are closed away. */
  protected listItemDisabled(item: HTMLElement): boolean {
    return (item as Partial<GlassRowBase>).disabled === true || this.listFormDisabled;
  }

  /**
   * True for a click that is not a selection click. Default: one on a control inside the row (the detail button, or one in the trailing
   * or accessory slot), or one in a nested list. A tree adds the disclosure triangle.
   */
  protected ignoreListClick(event: Event): boolean {
    return fromInsideRow(event, this);
  }

  /**
   * Sets the role of the container and what goes with it, on the `ElementInternals` of the host. Default: `listbox` (with
   * `aria-multiselectable` and `aria-required`) for a selectable list, `list` otherwise, and `aria-disabled`. A subclass that puts
   * the role on a native element of its shadow tree replaces it.
   */
  protected applyContainerSemantics(): void {
    const selectable = this.listSelectable;
    this.internals.role = selectable ? 'listbox' : 'list';
    this.internals.ariaMultiSelectable = this.selection === 'multiple' ? 'true' : null;
    this.internals.ariaRequired = selectable && this.listRequired ? 'true' : null;
    // A disabled list (or a disabled fieldset around it) is announced as disabled; axe also skips the dimmed text inside it.
    this.internals.ariaDisabled = this.listFormDisabled ? 'true' : null;
  }

  /** The rows were looked at again and the selection and the state of the rows are in step. Default: nothing. */
  protected listRefreshed(): void {}

  /** The selection changed or the list was updated: the form sends its value and checks its validity. Default: nothing. */
  protected listChanged(): void {}

  /** The roving focus controller of the keyboard. */
  protected get roving(): RovingFocusController {
    return this.#listbox.roving;
  }

  /** The rows as the list knows them now, without looking at the children again. */
  protected get cachedRows(): readonly GlassRowBase[] {
    return this.#rows;
  }

  /** True when the row is selected. */
  protected isRowSelected(row: GlassRowBase): boolean {
    return this.#isSelected(row);
  }

  /** Looks at the items and the roving tabindex again. Call it after something changed that the list does not observe (a group opened). */
  protected syncListbox(): void {
    this.#listbox.sync();
  }

  /** The selectable state changed (the sidebar went to links or back): the rows take the new role and the selection state follows. */
  protected listModeChanged(): void {
    this.#selectionModeChanged();
  }

  /** Selects the rows with these values, from code. Fires no event. */
  protected selectValues(values: readonly string[]): void {
    this.#selectValues(values);
  }

  /** Selects exactly these rows. With `user` it is an act of the user: a change fires `input` and then `change`. From code it fires nothing. */
  protected selectRows(rows: GlassRowBase[], { user = false }: { user?: boolean } = {}): void {
    if (!this.listSelectable) return;
    if (user) this.#listbox.selectByUser(rows);
    else this.#listbox.select(rows);
  }

  /** Runs `action` while the list writes `value` itself, so the write is not read as a request to select. */
  protected whileApplying(action: () => void): void {
    this.#applying = true;
    try {
      action();
    } finally {
      this.#applying = false;
    }
  }

  /** Back to the selection the rows had when they connected (a form reset). */
  protected resetSelection(): void {
    if (!this.listSelectable) return;
    const rows = this.#currentRows();
    let defaults = rows.filter((row) => row.defaultSelected);
    // The `value` attribute is the default when no row says so.
    if (defaults.length === 0 && this.listDefaultValue !== '') defaults = rows.filter((row) => row.itemValue === this.listDefaultValue);
    // A value set from code before the rows were known is the initial selection too.
    if (defaults.length === 0 && this.#initialValue !== null) defaults = rows.filter((row) => row.itemValue === this.#initialValue);
    this.#pendingValue = null;
    this.#pendingValues = null;
    this.#listbox.select(defaults);
  }

  #detailWarned = false;

  /** A row wanted the `detail` button in a selectable list (S13-j): warn once for the list. */
  rowDetailRefused(): void {
    if (this.#detailWarned) return;
    this.#detailWarned = true;
    devWarn(`accessory="detail" is not drawn in a selectable <${this.localName}> (an option holds no controls). Use it in a list without selection.`);
  }

  /** True once the list has shown its first rows. */
  get rowsSettled(): boolean {
    return this.#settled;
  }

  // `value` comes from the form mixin: the list mirrors the first selected value into it, and reads a `value` set from
  // code as a request to select that row (see `requestUpdate`).

  /** The values of the selected rows, in list order. Setting it selects the rows with these values; no event is fired. */
  get selectedValues(): string[] {
    // Values that still wait for their rows read back as set, until the rows are there and take them.
    if (this.#pendingValues !== null) return [...this.#pendingValues];
    if (this.#pendingValue !== null) return this.#pendingValue === '' ? [] : [this.#pendingValue];
    return this.#currentRows().filter((row) => this.#isSelected(row)).map((row) => row.itemValue);
  }

  set selectedValues(values: readonly string[]) {
    // No rows to select yet (not connected, not found yet, no selection yet): the values wait for them, like `value`.
    if (values.length > 0 && this.#mustWait()) {
      this.#pendingValues = [...values];
      this.#pendingValue = null;
      // `value` is the first selected value, here too.
      this.whileApplying(() => this.writeListValue(values[0] ?? ''));
      this.#queueRefresh();
      return;
    }
    this.#pendingValues = null;
    this.#selectValues(values);
  }

  /** True while a requested selection cannot be applied: the list is not connected, has no selection yet, or has no rows yet. */
  #mustWait(): boolean {
    return !this.isConnected || !this.listSelectable || this.#currentRows().length === 0;
  }

  /** The rows of this list, in order. Rows of a nested list are not included. */
  get rows(): readonly GlassRowBase[] {
    return this.#currentRows();
  }

  /** A row changed `selected` from code or markup: the list keeps the selection in step. */
  rowSelectedChanged(row: GlassRowBase): void {
    // A row the list has not taken in yet is read when it is (its `selected` is its first state, not a change).
    if (!this.listSelectable || !this.#adopted.has(row)) return;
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

  /** True when this list has never had the row: a row that is moved, put back or carried along with the list is not new. */
  rowIsNew(row: GlassRowBase): boolean {
    return !this.#known.has(row);
  }

  /**
   * Reads `value` set from code as a request to select that row. Lit calls this for every property change. A list without a
   * form has no `value`, so it never asks.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not while the base classes construct: the private fields do not exist yet (a brand check does not throw). From then
    // on a `value` counts at any time, also before the first render.
    if (!(#pendingValues in this)) return;
    if (name === 'value' && !this.#applying) this.#valueSetFromCode();
  }

  /** `value` was set from code: a request to select that row, or to wait for it when there are no rows yet. */
  #valueSetFromCode(): void {
    const value = this.readListValue();
    const wanted = value === '' ? [] : [value];
    // Rows not known yet (or no selection yet): keep the value until they are, and select it then.
    if (wanted.length > 0 && this.#mustWait()) {
      this.#pendingValue = value;
      this.#pendingValues = null;
      this.#queueRefresh();
      return;
    }
    this.#pendingValue = null;
    this.#pendingValues = null;
    // The value of a multiple list is its first selected value: setting it back keeps the whole selection.
    if (this.selection === 'multiple' && wanted.length === 1 && this.selectedValues[0] === wanted[0]) return;
    this.#selectValues(wanted);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // `hidden` of a row changes which row is the last visible one.
    this.#observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    this.#dirty = true;
    // A `value` attribute (or a property set before the upgrade) waits for its row.
    if (this.#pendingValue === null && !this.#settled && this.readListValue() !== '') this.#pendingValue = this.readListValue();
    // Not final: rows in the same task may still be added (or upgraded), and the value waits for them.
    this.#refresh(false);
    if (this.#pendingValue !== null || this.#pendingValues !== null) this.#queueRefresh();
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
    this.setCustomState('selectable', this.listSelectable);
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
    this.applyContainerSemantics();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('selection') && changed.get('selection') !== undefined) this.#selectionModeChanged();
    // Rows and sections without their own `platform` follow the list: tell them when it changed.
    const platform = this.resolvedPlatform;
    // The first time: sections that upgraded before this list did found no list, so they ask again (their role depends on it).
    if (this.#platform === undefined) queueMicrotask(() => this.#sectionsChanged());
    if (this.#platform !== undefined && this.#platform !== platform) {
      this.#currentRows();
      for (const row of this.#all) row.requestUpdate();
      for (const section of this.querySelectorAll<GlassElement>(this.sectionTagName)) section.requestUpdate();
      this.#updateSeparators();
    }
    this.#platform = platform;
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }

  #sectionsChanged(): void {
    for (const section of this.querySelectorAll<GlassElement>(this.sectionTagName)) section.requestUpdate();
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
    const all: GlassRowBase[] = [];
    // The rows that are no options (S14-u) register their tag when they connect; with none registered the selector is the old one.
    const kinds = rowKindTags();
    const selector = kinds.length === 0 ? this.rowTagName : `${this.rowTagName}, ${kinds.join(', ')}`;
    for (const element of this.querySelectorAll(selector)) {
      // A row of a nested list belongs to that list. A row that is not upgraded yet counts when it is.
      if (!(element instanceof GlassRowBase) || element.closest(this.localName) !== this) continue;
      // The registered kinds apply to every list-like (a sidebar too): only the owner of the row marks it.
      if (kinds.includes(element.localName) && findRowOwner(element) !== this) continue;
      all.push(element);
      if (!kinds.includes(element.localName)) rows.push(element);
      if (!this.#known.has(element)) {
        this.#known.add(element);
        this.#fresh.push(element);
      }
    }
    this.#rows = rows;
    this.#all = all;
    this.#dirty = false;
    if (this.#fresh.length > 0) this.#queueRefresh();
  }

  #queueRefresh(): void {
    this.#dirty = true;
    if (this.#refreshQueued) return;
    this.#refreshQueued = true;
    queueMicrotask(() => {
      this.#refreshQueued = false;
      this.#refresh(true);
    });
  }

  /**
   * Applies the value that waited for its row. It is applied as soon as a row has it; when no row has it by the last
   * pass (`final`, once rows exist) it is dropped, like a value that matches no option. A row that says `selected`
   * wins over a `value` attribute, like in a form reset.
   */
  #applyPending(rows: GlassRowBase[], final: boolean): void {
    const list = this.#pendingValues;
    if (list !== null && this.listSelectable && rows.length > 0) {
      const wanted = new Set(list);
      const match = rows.filter((row) => wanted.has(row.itemValue));
      if (match.length === 0 && !final) return;
      this.#pendingValues = null;
      if (match.length > 0) this.#listbox.select(match);
      return;
    }
    const pending = this.#pendingValue;
    if (pending === null || !this.listSelectable || rows.length === 0) return;
    const match = rows.filter((row) => row.itemValue === pending);
    if (match.length === 0 && !final) return;
    this.#pendingValue = null;
    if (match.length === 0) return;
    this.#initialValue = pending;
    const fromAttribute = pending === this.listDefaultValue;
    if (fromAttribute && rows.some((row) => row.selected || this.#isSelected(row))) return;
    this.#listbox.select(match);
  }

  /** The children changed: new rows learn their list, the selection and the form value follow. One pass, in one microtask. */
  #refresh(final = true): void {
    if (!this.isConnected) return;
    const rows = this.#currentRows();
    const fresh = this.#fresh;
    this.#fresh = [];
    const selectable = this.listSelectable;
    const kinds = rowKindTags();
    for (const row of fresh) {
      this.#adopted.add(row);
      row._ownerChanged();
      // A row that says `selected` (or `aria-selected="true"`) is selected, whatever the listbox did to it before. A row that is no option is not.
      if (selectable && !kinds.includes(row.localName) && (row.selected || this.#isSelected(row))) {
        row.setAttribute(SELECTED_ATTRIBUTE, 'true');
        if (!row.selected) row.selected = true;
      }
    }
    if (selectable) {
      if (this.selection === 'single') this.#keepLastSelected(rows);
      this.#applyPending(rows, final);
      this.#listbox.sync();
    }
    if (this.#all.length > 0 && !this.#settled) this.#settled = true;
    this.#updateLastVisible(this.#all);
    this.#afterSelectionChange();
    this.listRefreshed();
  }

  /**
   * Marks the last row without the `hidden` attribute of every list or section (no line under it). A hidden last row would
   * otherwise leave the line under the row above it. Runs once per batch of changes (child list or `hidden`).
   */
  #updateLastVisible(rows: readonly GlassRowBase[]): void {
    const done = new Set<Element | null>();
    for (let index = rows.length - 1; index >= 0; index--) {
      const row = rows[index]!;
      const last = !row.hasAttribute('hidden') && !done.has(row.parentElement);
      if (last) done.add(row.parentElement);
      row._setLastVisible(last);
    }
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
    const selectable = this.listSelectable;
    for (const row of rows) {
      if (!selectable) {
        row.removeAttribute('tabindex');
        row.removeAttribute(SELECTED_ATTRIBUTE);
      } else if (row.selected) {
        row.setAttribute(SELECTED_ATTRIBUTE, 'true');
      }
      row._ownerChanged();
    }
    // The rows that are no options take the new role too (a form row has none in a selectable list).
    const kinds = rowKindTags();
    if (kinds.length > 0) for (const row of this.#all) if (kinds.includes(row.localName)) row._ownerChanged();
    if (selectable && this.selection === 'single') this.#keepLastSelected(rows);
    if (selectable) this.#applyPending(rows, true);
    for (const section of this.querySelectorAll<GlassElement>(this.sectionTagName)) section.requestUpdate();
    this.#listbox.sync();
    this.#afterSelectionChange();
    this.listRefreshed();
  }

  #isSelected(row: GlassRowBase): boolean {
    return row.getAttribute(SELECTED_ATTRIBUTE) === 'true';
  }

  /** The listbox changed the selection (a user action, or `select()`): the rows, `value` and the form follow. */
  #selectionChanged(): void {
    // A choice (or `select()`) replaces a value that was still waiting for its row.
    this.#pendingValue = null;
    this.#pendingValues = null;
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
    // While a value waits for its row, `value` keeps it.
    if (this.listSelectable && this.#pendingValue === null && this.#pendingValues === null && value !== this.readListValue()) {
      this.whileApplying(() => this.writeListValue(value));
    }
    this.#updateSeparators();
    this.listChanged();
  }

  /** Selects the rows with these values, from code. Fires no event. */
  #selectValues(values: readonly string[]): void {
    if (!this.listSelectable) return;
    const wanted = new Set(values);
    this.#listbox.select(this.#currentRows().filter((row) => wanted.has(row.itemValue)));
  }

  /**
   * macOS: the line under a row is hidden when the next row is selected, because it would sit under the highlight.
   * The row above the highlight and the selected row itself lose their line; the rest are untouched.
   */
  #updateSeparators(): void {
    const active = this.listSelectable && this.resolvedPlatform === 'macos';
    if (!active && !this.#separatorStates) return;
    this.#separatorStates = active;
    const rows = this.#rows;
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]!;
      const next = rows[index + 1];
      row._setSeparatorHidden(active && next !== undefined && next.parentElement === row.parentElement && this.#isSelected(next));
    }
  }

}

/**
 * Base class of the lists that are form controls (B5): {@link GlassListCore} plus the form value (`glass-list`).
 *
 * With a `name` a selectable list is a form control (D: Q19): it submits one entry per selected row (the `value` of the
 * row), a form reset goes back to the selection the rows had when they connected, `required` makes an empty selection
 * invalid (`valueMissing`), and the selection is restored with the form state. `value` is the value of the first selected
 * row (empty when none); `selectedValues` is the list of all of them.
 */
export abstract class GlassListBase extends FormAssociatedMixin(GlassListCore) {
  /** A selectable list needs a selected row for the form to be valid (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  #customMessage = '';

  protected override get listFormDisabled(): boolean {
    return this.formDisabled;
  }

  protected override get listRequired(): boolean {
    return this.required;
  }

  protected override readListValue(): string {
    return this.value;
  }

  protected override writeListValue(value: string): void {
    this.value = value;
  }

  protected override get listDefaultValue(): string {
    return this.defaultValue;
  }

  protected override listChanged(): void {
    this.syncFormState();
  }

  override setCustomValidity(message: string): void {
    this.#customMessage = message;
    super.setCustomValidity(message);
    this.#applyValidity();
  }

  /** Called by the browser on `form.reset()`: back to the selection the rows had when they connected. */
  override formResetCallback(): void {
    this.whileApplying(() => super.formResetCallback());
    this.resetSelection();
  }

  /** Called by the browser when it restores the form state (history navigation, autofill): the selected values. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // Not `super`: it would write the state into `value`.
    const values = parseSelectionState(state);
    if (values) this.selectValues(values);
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

  /** Keeps the validity in step with `required` and `disabled`. Lit calls this for every property change. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    if ((name === 'disabled' || name === 'required') && this.hasUpdated) this.#applyValidity();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#applyValidity();
  }

  #applyValidity(): void {
    if (!this.hasUpdated) return;
    const rows = this.cachedRows;
    applySelectionValidity(this.internals, {
      customMessage: this.#customMessage,
      valueMissing: this.required && this.selection !== 'none' && !this.formDisabled && !rows.some((row) => this.isRowSelected(row)),
      anchor: rows[0],
    });
  }
}
