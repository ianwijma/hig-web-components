import { html, nothing, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import type { TablerIconData } from '../../icons/types';
import { ResizeHandleController } from '../../interaction/resize-handle';
import { resolveDirection } from '../../locale/resolve';
import { DEFAULT_OPENS_COLUMN_LABEL, DEFAULT_RESIZE_LABEL } from '../../locale/strings';
import { FormAssociatedMixin, type GlassFormValue } from '../../mixins/form-associated';
import { applySelectionValidity, parseSelectionState } from '../../mixins/selection-form';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassList } from '../list/list';
import { GlassListRow } from '../list-row/list-row';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { columnViewStyles } from './column-view.styles';

/** An item of a column view. Plain data: set `items` to a list of these. */
export interface GlassColumnViewItem {
  /** The id of the item: not empty, and unique in the whole column view. It is what `value`, `selectedPath` and the form value hold. */
  id: string;
  /** The text of the item. */
  label: string;
  /** An icon before the text: one `tabler<Name>` export (G5-1). */
  icon?: TablerIconData;
  /** The item cannot be focused by keys or selected by the user. */
  disabled?: boolean;
  /** The items below this one. With a list, also an empty one, the item has a chevron and opens a column. Without it the item is a leaf. */
  children?: readonly GlassColumnViewItem[];
}

/** How many items can be selected: one, or several of one column. */
export type GlassColumnViewSelection = 'single' | 'multiple';

/** True when two lists hold the same strings in the same order. */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** Where an item stands: the item and the one above it. */
interface Entry {
  readonly item: GlassColumnViewItem;
  readonly parent: GlassColumnViewItem | null;
}

/** A column on screen: the items below one item, or the ones of the top level. */
interface Column {
  /** Stays the same while the column shows the items of the same parent, so its elements and its scroll position stay. */
  readonly key: string;
  /** The id of its list in the shadow tree. */
  readonly listId: string;
  depth: number;
  /** The label of the item above: the name of the list. `null` for the first column, which has the name of the view. */
  label: string | null;
  items: readonly GlassColumnViewItem[];
  /** The column went away and fades out. */
  leaving: boolean;
}

/** How far (px) a new column slides in, from the side of the column it opens from. */
const SLIDE = 24;

/** The key of the first column. The others have the id of their parent behind another prefix, so an id can never be this key. */
const ROOT_KEY = 'root';

/**
 * A browser for a hierarchy in columns, like the column view of the Finder (C3-08): the first column shows the top level, and choosing
 * an item with items below it shows those in the next column.
 *
 * - **Data.** Set `items`, plain data like the rows of `glass-outline-view` (S16-b): `id`, `label`, `icon`, `disabled` and `children`. To
 *   load a level when it is opened, give the item an empty `children` list, listen to `change` and set new `items`; the selection, the
 *   open columns and their scroll positions stay.
 * - **Selection.** `single` (the default): one item is selected and `value` is its id. The items above it are selected in their own
 *   columns, and `selectedPath` is the list of all of them from the first column. A choice by the user fires the native `input` and then
 *   `change`. Setting `value` opens the columns on the way to that item and fires nothing.
 * - **Several items.** With `selection="multiple"` the user can select several items of one column, as in the Finder: Shift with an
 *   arrow or a click, Control or Command with a click or with A, and Space takes one in or out. `selectedValues` holds them, `value` is
 *   the first one, and no column opens after them. A click, a tap or an arrow without these keys selects one item again.
 * - **Semantics.** A `group` with one `listbox` per column (each a `glass-list`), named by the item it belongs to; the first one and the
 *   group have the name of the view (`label`, `aria-label` or `aria-labelledby`). An option cannot have `aria-expanded`, so an item with
 *   items below it has a description (`opens-label`), and while its column is open `aria-controls` points at that column.
 * - **Keys.** Up, Down, Home, End, PageUp, PageDown and typing move within a column, and the selection follows (S13-e). Right goes to the
 *   first item of the next column, Left to the item it belongs to. They swap in right-to-left text. Each column is one Tab stop.
 * - **Preview.** What is in the `preview` slot is shown after the last column while the selected item is a leaf. The app fills it on `change`.
 * - **Widths.** Each column but the preview has a resize handle, an APG window splitter with the keys and the double click reset of the
 *   split view (S36). `column-width` is the width of a column the user has not resized; `fixed` removes the handles. No event is fired.
 * - **Size.** A column scrolls when the view has a height (`block-size` on the element); without one the view is as high as its longest
 *   column. The columns scroll sideways when they do not fit, and a new column scrolls into view.
 * - **Form** (D: Q19). With a `name` it submits one entry per selected item; `required`, reset and restore work like a native `<select>`.
 * - **Motion** (Q12). A new column slides and fades in, one that goes away fades out; Reduce Motion only fades, `motion="none"` is instant.
 *
 * It is a macOS pattern: both platforms draw the macOS look, iOS with its own row height and text (like S16-f).
 *
 * Native wrapping (D: Q18) is not possible: a `<select size>` cannot draw a chevron or an icon, and HTML has no column browser.
 *
 * @example
 * // <glass-column-view label="Files" style="block-size: 20rem"></glass-column-view>
 * // view.items = [{ id: 'docs', label: 'Documents', children: [{ id: 'notes', label: 'Notes' }] }, { id: 'readme', label: 'Readme' }];
 * // view.value = 'notes';
 *
 * @tagname glass-column-view
 *
 * @slot preview - Shown after the last column while the selected item is a leaf.
 *
 * @csspart base - The strip of columns (the `group`). It scrolls sideways.
 * @csspart column - A column.
 * @csspart list - The `glass-list` of a column.
 * @csspart row - A `glass-list-row`.
 * @csspart divider - The resize handle of a column (the separator).
 * @csspart preview - The box of the preview.
 *
 * @cssstate resizing - A resize handle is being dragged.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The lines are stronger.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). The lines are stronger.
 *
 * @fires input - The user chose an item. Native event, composed. Not fired when code sets `value`.
 * @fires change - The user chose an item. Native event. Not fired when code sets `value`.
 *
 * @attr {'small' | 'medium' | 'large'} control-size - Row height (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassColumnView extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-column-view';

  /** @internal The elements the template uses. `define(GlassColumnView)` registers them first (G26-e). */
  static dependencies = [GlassList, GlassListRow, GlassTablerIcon];

  static override styles = columnViewStyles;

  /** A column slides and fades in (`enter`) and fades out (`exit`). */
  static motion: MotionMap = { enter: { token: 'spring.smooth' }, exit: { token: 'spring.smooth' } };

  /** The items of the first column, with the ones below them in `children`. Plain data: to change something, set a new list. */
  @property({ attribute: false })
  accessor items: readonly GlassColumnViewItem[] = [];

  /** How many items can be selected: `single` (default), or `multiple`: several items of one column, as in the Finder. */
  @property({ reflect: true })
  accessor selection: GlassColumnViewSelection = 'single';

  /** The accessible name. `aria-label` and `aria-labelledby` on the host name it too, and win over `label`. */
  @property({ reflect: true })
  accessor label = '';

  /** The form is only valid with a selected item (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** The width in px of a column the user has not resized, kept within the limits of a column. Default: the `column-view-width` token. */
  @property({ type: Number, attribute: 'column-width', reflect: true })
  accessor columnWidth: number | null = null;

  /** The user cannot resize the columns: no handles. */
  @property({ type: Boolean, reflect: true })
  accessor fixed = false;

  /** The word before the name of the column in the accessible name of a resize handle. Default `Resize`. */
  @property({ attribute: 'resize-label' })
  accessor resizeLabel = '';

  /** The description of an item with items below it, for assistive technology. Default `Opens a column`. */
  @property({ attribute: 'opens-label' })
  accessor opensLabel = '';

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  /** Every item by its id, for the `items` it was made from. */
  #index = new Map<string, Entry>();
  #indexed: readonly GlassColumnViewItem[] | null = null;
  #idsWarned = false;
  #customMessage = '';
  /** The columns in the template: the open ones in order, then the ones that fade out. */
  #columns: Column[] = [];
  #nextListId = 0;
  /** The ids of the path at the last update: where the selection falls back to when new items do not have the selected one. */
  #lastPath: readonly string[] = [];
  /** `value` was set to something else than what the last update showed. */
  #valueSet = false;
  /** The value as it was set last, before {@link sanitizeValue}. */
  #rawValue = '';
  /** The selected ids when there is more than one, in the order of their column. The first one is `value`. */
  #several: readonly string[] = [];
  /** The ids that were set while there were no items yet. */
  #waiting: readonly string[] | null = null;
  /** True while the view writes `value` together with {@link #several}. */
  #applying = false;
  /** True when a list told about a choice during the click or key that is being handled now. */
  #listChose = false;
  /** The column that had the focus before an update. */
  #focusedColumn: Column | null = null;
  /** The widths in px the user gave the columns, by depth. */
  readonly #widths = new Map<number, number>();
  readonly #resizers = new Map<number, ResizeHandleController>();
  #resizing: number | null = null;
  #hasPreview = false;

  constructor() {
    super();
    const options = { fallbackName: () => this.label || null };
    new GlassLabelController(this, () => this.renderRoot?.querySelector('.base'), options);
    new GlassLabelController(this, () => this.#listAt(0), options);
    this.addEventListener('click', this.#beforeList, true);
    this.addEventListener('keydown', this.#beforeList, true);
  }

  // --- Public surface ---

  /** The ids of the selected items, one per column from the first; the last one is `value`. Empty when nothing is selected. */
  get selectedPath(): string[] {
    return this.#path().map((item) => item.id);
  }

  /**
   * The ids of the selected items, in the order of their column: one, or several with `selection="multiple"`. Setting it selects these
   * items and fires no event; ids of another column than the first one, and ids no item has, are left out.
   */
  get selectedValues(): string[] {
    // Ids that wait for their items read back as set.
    if (this.#waiting && this.items.length === 0) return this.selection === 'multiple' ? [...this.#waiting] : this.#waiting.slice(0, 1);
    if (this.selection === 'multiple' && this.#several.length > 1 && this.#several[0] === this.value) return [...this.#several];
    return this.value === '' ? [] : [this.value];
  }

  set selectedValues(ids: readonly string[]) {
    const entries = this.#entries();
    const first = ids.find((id) => entries.has(id));
    if (this.items.length === 0) {
      // Nothing is known yet: they all wait, `value` is the first one. The items that come say which of them are in one column.
      this.#apply(ids.slice(0, 1));
      this.#waiting = ids.length > 0 ? [...ids] : null;
      this.syncFormState();
    } else if (first === undefined) this.#apply([]);
    else this.#apply(this.#siblings(first).filter((id) => ids.includes(id)));
  }

  /** The ids of the items in the same column as this one. */
  #siblings(id: string): string[] {
    return (this.#entries().get(id)?.parent?.children ?? this.items).map((item) => item.id);
  }

  /** Writes the selection. A view that is not `multiple` keeps the first one. */
  #apply(ids: readonly string[]): void {
    this.#several = this.selection === 'multiple' && ids.length > 1 ? [...ids] : [];
    this.#waiting = null;
    this.#applying = true;
    this.value = ids[0] ?? '';
    this.#applying = false;
    // `value` can be the same while the others changed.
    this.requestUpdate();
  }

  /** Gives the focus to the selected item, else to the first item of the first column. */
  override focus(options?: FocusOptions): void {
    const rows = this.#listAt(Math.max(this.#lastPath.length - 1, 0))?.rows ?? [];
    const row = rows.find((item) => item.selected && !item.disabled) ?? this.#listAt(0)?.rows.find((item) => !item.disabled);
    if (row) row.focus(options);
    else super.focus(options);
  }

  // --- Items and value ---

  /** The index of the items there are now. */
  #entries(): Map<string, Entry> {
    if (this.#indexed === this.items) return this.#index;
    const index = new Map<string, Entry>();
    let twice = false;
    const walk = (items: readonly GlassColumnViewItem[], parent: GlassColumnViewItem | null): void => {
      for (const item of items) {
        if (index.has(item.id)) twice = true;
        else index.set(item.id, { item, parent });
        if (item.children) walk(item.children, item);
      }
    };
    walk(this.items, null);
    this.#index = index;
    this.#indexed = this.items;
    if (twice && !this.#idsWarned) {
      this.#idsWarned = true;
      devWarn(`<${this.localName}> has items with the same id. Ids must be unique in the whole column view: the selection uses them.`);
    }
    return index;
  }

  /** The selected item and the ones above it, from the first column. */
  #path(): GlassColumnViewItem[] {
    const path: GlassColumnViewItem[] = [];
    const entries = this.#entries();
    for (let entry = entries.get(this.value); entry; entry = entry.parent ? entries.get(entry.parent.id) : undefined) path.unshift(entry.item);
    return path;
  }

  /** An id no item has is no selection, like a `<select>` value without an option. While there are no items yet it waits for them. */
  protected override sanitizeValue(raw: string): string {
    // The base may read the value before the fields of this class exist.
    if (!(#indexed in this)) return raw;
    this.#rawValue = raw;
    if (raw === '' || this.items.length === 0) return raw;
    return this.#entries().has(raw) ? raw : '';
  }

  /** The user chose these items of one column. */
  #choose(ids: readonly string[]): void {
    if (this.formDisabled || sameIds(ids, this.selectedValues)) return;
    this.#apply(ids);
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // --- Form ---

  protected override formValue(): GlassFormValue {
    const ids = this.selectedValues;
    if (ids.length < 2 || !this.name) return ids[0] ?? null;
    const data = new FormData();
    for (const id of ids) data.append(this.name, id);
    return data;
  }

  protected override formState(): GlassFormValue {
    return JSON.stringify(this.selectedValues);
  }

  /** Called by the browser when it restores the form state (history navigation, autofill): the selected ids. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // Not `super`: it would write the state into `value`.
    const ids = parseSelectionState(state);
    if (ids) this.selectedValues = ids;
  }

  protected override syncFormState(): void {
    super.syncFormState();
    this.#applyValidity();
  }

  override setCustomValidity(message: string): void {
    this.#customMessage = message;
    super.setCustomValidity(message);
    this.#applyValidity();
  }

  override formResetCallback(): void {
    this.#several = [];
    this.#waiting = null;
    super.formResetCallback();
    this.#applyValidity();
  }

  /** Keeps the validity in step with the value and with `required`, in the same task. Lit calls this for every property change. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not while the base classes construct: the private fields do not exist yet.
    // At once, so a form that is read in the same task has them.
    if (name === 'items' && #valueSet in this && this.#waiting && this.items.length > 0) this.selectedValues = this.#waiting;
    if (name === 'value' && #valueSet in this) {
      const value = this.value;
      if (!this.#applying && this.#waiting) {
        this.#waiting = null;
        this.syncFormState();
      }
      // Setting the value it has already (a framework does that on every render) asks for nothing.
      this.#valueSet = this.#rawValue !== (this.#lastPath.at(-1) ?? '');
      // `value` is the first of several: setting it back keeps them all, like a `multiple` list. Another one is the only one.
      if (!this.#applying && this.#several.length > 0 && this.#several[0] !== value) {
        this.#several = [];
        this.syncFormState();
      }
    }
    if (this.hasUpdated && (name === 'value' || name === 'disabled' || name === 'required' || name === 'items')) this.#applyValidity();
  }

  #applyValidity(): void {
    if (!this.hasUpdated) return;
    applySelectionValidity(this.internals, {
      customMessage: this.#customMessage,
      // An id that waits for its item is no selection yet.
      valueMissing: this.required && !this.formDisabled && !this.#entries().has(this.value),
      anchor: this.#listAt(0) ?? undefined,
    });
  }

  // --- Columns ---

  #elements(): HTMLElement[] {
    return [...(this.renderRoot?.querySelectorAll<HTMLElement>('.column:not([data-leaving])') ?? [])];
  }

  #elementOf(column: Column): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>(`#${column.listId}`)?.closest<HTMLElement>('.column') ?? null;
  }

  #listAt(depth: number): GlassList | null {
    return this.#elements()[depth]?.querySelector<GlassList>('.list') ?? null;
  }

  /** Works out the columns for the path. The ones that are no longer part of it stay behind to fade out, unless `keep` is false. */
  #plan(path: readonly GlassColumnViewItem[], keep: boolean): void {
    const known = new Map(this.#columns.map((column) => [column.key, column]));
    const open = (key: string, depth: number, label: string | null, items: readonly GlassColumnViewItem[]): Column => {
      const column = known.get(key) ?? { key, listId: `list-${this.#nextListId++}`, depth, label, items, leaving: false };
      known.delete(key);
      return Object.assign(column, { depth, label, items, leaving: false });
    };
    const columns = [open(ROOT_KEY, 0, null, this.items)];
    // Several selected items open no column.
    const parents = this.selectedValues.length > 1 ? path.slice(0, -1) : path;
    for (const item of parents) if (item.children) columns.push(open(`item:${item.id}`, columns.length, item.label, item.children));
    if (keep) for (const column of known.values()) columns.push(Object.assign(column, { leaving: true }));
    this.#columns = columns;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const entries = this.#entries();
    if (changed.has('items') && this.#lastPath.length > 0 && !this.#valueSet) {
      // Of several selected items the ones that are still there stay.
      const left = this.#several.filter((id) => entries.has(id));
      if (left.length > 0 && left.length < this.#several.length) this.selectedValues = left;
      // The selected item is gone: the nearest item above it that is still there is selected, and nothing when there is none. No
      // event: this is a change from code. A value set together with the new items is what the app wants, and stays.
      else if (!entries.has(this.value)) this.#apply(this.#lastPath.filter((id) => entries.has(id)).slice(-1));
    }
    if (changed.has('selection') && this.selection !== 'multiple' && this.#several.length > 0) this.#apply([this.value]);
    this.#valueSet = false;
    const focused = this.shadowRoot?.activeElement;
    this.#focusedColumn = focused instanceof GlassListRow ? (this.#columns.find((column) => this.#elementOf(column)?.contains(focused)) ?? null) : null;
    const path = this.#path();
    this.#lastPath = path.map((item) => item.id);
    this.#plan(path, this.hasUpdated && !changed.has('items'));
    this.#hasPreview = this.querySelector(':scope > [slot="preview"]') !== null;
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.setCustomState('reduced-transparency', this.#preferences.value.reducedTransparency);
    const count = this.fixed ? 0 : this.#columns.filter((column) => !column.leaving).length;
    for (const [depth, resizer] of this.#resizers) {
      if (depth < count) continue;
      resizer.dispose();
      this.#resizers.delete(depth);
      this.#endResizing(depth);
    }
    for (let depth = 0; depth < count; depth++) this.#ensureResizer(depth);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const path = this.#lastPath;
    const elements = this.#elements();
    elements.forEach((element, depth) => {
      const list = element.querySelector<GlassList>('.list');
      const ids = depth === path.length - 1 ? this.selectedValues : path.slice(depth, depth + 1);
      if (list && !sameIds(list.selectedValues, ids)) list.selectedValues = ids;
    });
    // The column with the focus went away, or has no item left that can take it (code did that: the user's own choice is in a column that
    // stays). When only the focused item went, the list gives the focus to the one next to it.
    const focused = this.#focusedColumn;
    this.#focusedColumn = null;
    if (focused && (focused.leaving || !this.#columns.includes(focused) || focused.items.every((item) => item.disabled))) this.focus({ preventScroll: true });
    this.#applyWidths();
    this.#applyValidity();
    this.#animate(changed);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The resize controllers were disposed at the disconnect: render again to make them.
    if (this.hasUpdated && this.#resizers.size === 0) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const [depth, resizer] of this.#resizers) {
      resizer.dispose();
      this.#endResizing(depth);
    }
    this.#resizers.clear();
  }

  /** The list ids that are open and the ones that fade out, as the last update left them. */
  #shown = new Set<string>();
  #fading = new Set<string>();

  /** Moves the columns that came and went since the last update, and scrolls a new one into view. */
  #animate(changed: PropertyValues): void {
    const first = this.#shown.size === 0;
    const shown = new Set<string>();
    const fading = new Set<string>();
    let opened = false;
    for (const column of this.#columns) {
      const id = column.listId;
      (column.leaving ? fading : shown).add(id);
      const element = this.#elementOf(column);
      const target = element?.querySelector<HTMLElement>('.scroller');
      if (!element || !target) continue;
      if (column.leaving) {
        if (!this.#fading.has(id)) void this.#leave(column, element, target);
      } else if (!this.#shown.has(id)) {
        opened = true;
        element.style.insetInlineStart = '';
        const back = this.#fading.has(id);
        // The first columns and the ones that new data brought are just there.
        if (back || (!first && !changed.has('items'))) {
          const side = resolveDirection(this) === 'rtl' ? SLIDE : -SLIDE;
          void this.#motion.run('enter', { opacity: 1, x: 0 }, { target, ...(back ? {} : { from: { opacity: 0, x: side } }) });
        }
      }
    }
    this.#shown = shown;
    this.#fading = fading;
    if (opened || changed.has('value')) this.#revealLast(first);
    if (first || changed.has('value')) void this.#revealSelected();
  }

  /** Scrolls every column as little as needed to show its selected item: code can choose one that is far down. */
  async #revealSelected(): Promise<void> {
    const rows = this.#elements().flatMap((_, depth) => this.#listAt(depth)?.rows.filter((row) => row.selected) ?? []);
    await Promise.all(rows.map((row) => row.updateComplete));
    for (const row of rows) {
      const scroller = row.closest<HTMLElement>('.scroller');
      if (!scroller) continue;
      const box = scroller.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      // Not `scrollIntoView`: it would scroll the page too.
      if (rect.top < box.top) scroller.scrollTop -= box.top - rect.top;
      else if (rect.bottom > box.bottom) scroller.scrollTop += rect.bottom - box.bottom;
    }
  }

  /** Fades a column out where it stood, then drops it, unless it was opened again meanwhile. */
  async #leave(column: Column, element: HTMLElement, target: HTMLElement): Promise<void> {
    const before = this.#elements().slice(0, column.depth);
    // glass-allow-value: the place the column had, the measured width of the columns before it
    element.style.insetInlineStart = `${before.reduce((sum, other) => sum + other.offsetWidth, 0)}px`;
    await this.#motion.run('exit', { opacity: 0 }, { target });
    if (!column.leaving || !this.#columns.includes(column)) return;
    this.#columns = this.#columns.filter((other) => other !== column);
    this.requestUpdate();
  }

  /** Scrolls the strip so that the end of the last column (or of the preview) is in view, but never the start of the focused column out of it. */
  #revealLast(instant: boolean): void {
    const base = this.renderRoot?.querySelector<HTMLElement>('.base');
    const elements = this.#elements();
    const preview = base?.querySelector<HTMLElement>('.preview:not([hidden])');
    const last = preview ?? elements.at(-1);
    if (!base || !last || base.scrollWidth <= base.clientWidth) return;
    const sign = resolveDirection(this) === 'rtl' ? -1 : 1;
    const box = base.getBoundingClientRect();
    const start = (rect: DOMRect): number => (sign === 1 ? rect.left : -rect.right);
    const end = (rect: DOMRect): number => (sign === 1 ? rect.right : -rect.left);
    let distance = end(last.getBoundingClientRect()) - end(box);
    const focused = elements.find((element) => element.contains(this.shadowRoot?.activeElement ?? null));
    if (focused) distance = Math.min(distance, start(focused.getBoundingClientRect()) - start(box));
    if (distance > 0) base.scrollBy({ left: distance * sign, behavior: !instant && this.hasCustomState('motion-full') ? 'smooth' : 'instant' });
  }

  // --- Keyboard and pointer ---

  /** The list of a column changed its selection: this is the choice. Its `input` stops here, the view fires its own. */
  readonly #onListInput = (event: Event): void => {
    event.stopPropagation();
    this.#listChose = true;
    const list = event.currentTarget as GlassList;
    const ids = list.selectedValues;
    // The last one was taken out: the item above is what is left of the path.
    const above = this.selectedPath[this.#elements().findIndex((element) => element.contains(list)) - 1];
    this.#choose(ids.length > 0 ? ids : above === undefined ? [] : [above]);
  };

  /**
   * Before the list sees a click or a key. What follows it here may only choose when the list did not: a `change` handler can have set
   * another value by then. Enter chooses the one item, also in a `multiple` view, where the list would take it out.
   */
  readonly #beforeList = (event: Event): void => {
    this.#listChose = false;
    if (!(event instanceof KeyboardEvent) || event.key !== 'Enter' || this.selection !== 'multiple') return;
    const row = this.#rowOf(event);
    if (!row || event.composedPath()[0] !== row || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || this.formDisabled) return;
    event.preventDefault();
    this.#listChose = true;
    this.#choose([row.itemValue]);
  };

  /** The row an event started on or in, when it is one that can be used. */
  #rowOf(event: Event): GlassListRow | null {
    const row = event.composedPath().find((node): node is GlassListRow => node instanceof GlassListRow);
    return row && !row.disabled ? row : null;
  }

  /** A click on an item that is selected in its column already, but has a selected item below it: the columns after its own close. */
  readonly #onClick = (event: MouseEvent): void => {
    if (this.#listChose || event.shiftKey || event.ctrlKey || event.metaKey) return;
    const row = this.#rowOf(event);
    if (row) this.#choose([row.itemValue]);
  };

  /** A press beside the rows moves no focus: the shadow root would hand it to the first item of the first column. */
  readonly #onMouseDown = (event: MouseEvent): void => {
    const target = event.composedPath()[0];
    if (target instanceof Element && target.matches('.base, .column, .scroller, .list')) event.preventDefault();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || this.formDisabled) return;
    const row = this.#rowOf(event);
    if (!row || event.composedPath()[0] !== row) return;
    if (event.key === 'Enter' || event.key === ' ') {
      // The list selected it, unless it was selected already: then this is the same as a click on it.
      if (!this.#listChose && this.selection !== 'multiple') this.#choose([row.itemValue]);
      return;
    }
    const rtl = resolveDirection(this) === 'rtl';
    const forward = event.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    const back = event.key === (rtl ? 'ArrowRight' : 'ArrowLeft');
    if (!forward && !back) return;
    // Also at the ends: the arrow would scroll the strip.
    event.preventDefault();
    const depth = this.#elements().findIndex((element) => element.contains(row));
    const path = this.selectedPath;
    if (forward && (path[depth] !== row.itemValue || this.selectedValues.length > 1)) {
      // The focus came with Tab and nothing is chosen in this column yet, or several items are: this one opens its column first.
      this.#choose([row.itemValue]);
      return;
    }
    const list = this.#listAt(depth + (forward ? 1 : -1));
    const next = forward ? list?.rows.find((item) => !item.disabled) : list?.rows.find((item) => item.itemValue === path[depth - 1] && !item.disabled);
    if (!next) return;
    next.focus();
    this.#choose([next.itemValue]);
  };

  // --- Widths ---

  #handle(depth: number): HTMLElement | null {
    return this.#elements()[depth]?.querySelector<HTMLElement>('[part="divider"]') ?? null;
  }

  /** A limit of a column in px, from its token. */
  #limit(name: 'min' | 'max'): number {
    const token = parseFloat(getComputedStyle(this).getPropertyValue(`--glass-size-column-view-${name}`));
    return Number.isFinite(token) ? token : name === 'min' ? 0 : Number.MAX_SAFE_INTEGER;
  }

  #setWidth(depth: number, width: number): void {
    if (this.formDisabled) return;
    this.#widths.set(depth, Math.min(Math.max(Math.round(width), this.#limit('min')), this.#limit('max')));
    this.#applyWidths();
  }

  #ensureResizer(depth: number): void {
    if (this.#resizers.has(depth)) return;
    this.#resizers.set(
      depth,
      new ResizeHandleController(this, {
        handle: () => this.#handle(depth),
        edge: () => 'trailing',
        width: () => this.#elements()[depth]?.offsetWidth ?? 0,
        min: () => this.#limit('min'),
        max: () => this.#limit('max'),
        setWidth: (width) => this.#setWidth(depth, width),
        reset: () => {
          if (this.formDisabled) return;
          this.#widths.delete(depth);
          this.#applyWidths();
        },
        onStart: () => {
          this.#resizing = depth;
          this.setCustomState('resizing', true);
        },
        onEnd: () => this.#endResizing(depth),
        onCancel: () => this.#endResizing(depth),
      }),
    );
  }

  #endResizing(depth: number): void {
    if (this.#resizing !== depth) return;
    this.#resizing = null;
    this.setCustomState('resizing', false);
  }

  /** Writes the widths (the styles hold them within the limits) and what the handles say about them. */
  #applyWidths(): void {
    const own = this.columnWidth;
    const fallback = typeof own === 'number' && Number.isFinite(own) ? own : undefined;
    this.#elements().forEach((element, depth) => {
      const width = this.#widths.get(depth) ?? fallback;
      // glass-allow-value: the width the user or the app gave the column, a number of px
      element.style.inlineSize = width === undefined ? '' : `${width}px`;
      const handle = this.#handle(depth);
      if (!handle) return;
      const min = this.#limit('min');
      const max = this.#limit('max');
      handle.setAttribute('aria-valuenow', String(Math.min(Math.max(element.offsetWidth, min), max)));
      handle.setAttribute('aria-valuemin', String(min));
      handle.setAttribute('aria-valuemax', String(max));
    });
  }

  // --- Rendering ---

  #renderRow(item: GlassColumnViewItem, opened: Column | undefined): TemplateResult {
    const icon = item.icon ? html`<glass-tabler-icon slot="leading" .icon=${item.icon}></glass-tabler-icon>` : nothing;
    return html`<glass-list-row
      class="row"
      part="row"
      value=${item.id}
      accessory=${item.children ? 'disclosure' : 'none'}
      ?disabled=${item.disabled === true}
      aria-description=${ifDefined(item.children ? this.opensLabel || DEFAULT_OPENS_COLUMN_LABEL : undefined)}
      aria-controls=${ifDefined(opened?.listId)}
    >${icon}${item.label}</glass-list-row>`;
  }

  #renderHandle(column: Column): TemplateResult | typeof nothing {
    const resizer = this.#resizers.get(column.depth);
    if (!resizer || column.leaving) return nothing;
    const name = column.label ?? (this.getAttribute('aria-label') || this.label);
    return html`<div
      part="divider"
      role="separator"
      aria-orientation="vertical"
      aria-label=${`${this.resizeLabel || DEFAULT_RESIZE_LABEL} ${name}`.trim()}
      aria-controls=${column.listId}
      tabindex=${this.formDisabled ? '-1' : '0'}
      aria-disabled=${ifDefined(this.formDisabled ? 'true' : undefined)}
      @keydown=${resizer.keydown}
      @dblclick=${resizer.dblclick}
      @pointerdown=${resizer.pointerdown}
      @pointerup=${resizer.pointerup}
      @pointercancel=${resizer.pointercancel}
    ></div>`;
  }

  #renderColumn(column: Column): TemplateResult {
    const next = this.#columns.find((other) => !other.leaving && other.depth === column.depth + 1);
    return html`<div class="column" part="column" ?data-leaving=${column.leaving} ?inert=${column.leaving}><div class="scroller" tabindex="-1"><glass-list
      class="list"
      part="list"
      id=${column.listId}
      platform="macos"
      variant="plain"
      selection=${this.selection === 'multiple' ? 'multiple' : 'single'}
      ._followsFocus=${true}
      aria-label=${ifDefined(column.label ?? undefined)}
      ?disabled=${this.formDisabled}
      @input=${this.#onListInput}
    >${repeat(
      column.items,
      (item) => item.id,
      (item) => this.#renderRow(item, !column.leaving && next?.key === `item:${item.id}` ? next : undefined),
    )}</glass-list></div>${this.#renderHandle(column)}</div>`;
  }

  protected override render(): TemplateResult {
    const id = this.#lastPath.at(-1);
    const leaf = id !== undefined && this.selectedValues.length === 1 && this.#entries().get(id)?.item.children === undefined;
    // `tabindex="-1"` on what scrolls: Firefox makes a scroll box a Tab stop, and the rows are the Tab stops here.
    return html`<div
      class="base"
      part="base"
      role="group"
      tabindex="-1"
      aria-disabled=${ifDefined(this.formDisabled ? 'true' : undefined)}
      @click=${this.#onClick}
      @keydown=${this.#onKeyDown}
      @mousedown=${this.#onMouseDown}
    >${repeat(
      this.#columns,
      (column) => column.key,
      (column) => this.#renderColumn(column),
    )}<div class="preview" part="preview" ?hidden=${!leaf || !this.#hasPreview}><slot name="preview" @slotchange=${this.#onPreviewChange}></slot></div></div>`;
  }

  readonly #onPreviewChange = (event: Event): void => {
    if ((event.target as HTMLSlotElement).assignedElements().length > 0 !== this.#hasPreview) this.requestUpdate();
  };
}
