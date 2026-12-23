import { html, nothing, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlassLabelController } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { isComposing } from '../interaction/key-map';
import { ListboxController } from '../interaction/listbox';
import { ResizeHandleController } from '../interaction/resize-handle';
import type { RovingFocusController } from '../interaction/roving-focus';
import { resolveLocale } from '../locale/resolve';
import { DEFAULT_ASCENDING_LABEL, DEFAULT_DESCENDING_LABEL, DEFAULT_RESIZE_LABEL, DEFAULT_SORTED_BY_LABEL } from '../locale/strings';
import { FormAssociatedMixin, type GlassFormValue } from '../mixins/form-associated';

/** A column of a table. Plain data: set `columns` to a list of these. */
export interface GlassTableColumn {
  /** The key of the column: the name of the cell in {@link GlassTableRow.cells}, and the key of the sort. Unique in the table. */
  key: string;
  /** The text of the header cell. It is also the accessible name of the sort button and of the resize handle. */
  label: string;
  /** The user can sort by this column (the header holds a button). Default false. */
  sortable?: boolean;
  /** The user can resize this column (the header holds a resize handle). Default true. */
  resizable?: boolean;
  /** The width in px, kept within `minWidth` and `maxWidth`. Without it the column shares the space that is left, within its limits. */
  width?: number;
  /**
   * The smallest width in px the column ever has: on screen, and for a drag or a key. Default: the `table-column-min` token. When it
   * is larger than `maxWidth`, it wins: the column is `minWidth` wide.
   */
  minWidth?: number;
  /**
   * The largest width in px the column ever has: on screen (a table whose columns all reach their limit leaves the rest of its width
   * empty after the last column, like a macOS table), and for a drag or a key. Default: no limit (End does nothing; `aria-valuemax`
   * is the room the table has).
   */
  maxWidth?: number;
  /** The alignment of the text of the column. Default `start`. */
  align?: 'start' | 'center' | 'end';
}

/** A row of a table. Plain data: set `rows` to a list of these. */
export interface GlassTableRow {
  /** The id of the row. Unique in the table. It is what `selectedIds` and the form value hold. */
  id: string;
  /** The text of each cell, by the key of its column. */
  cells: Record<string, string | number>;
  /** The row cannot be focused by keys or selected by the user. */
  disabled?: boolean;
  /** The rows below this row. Only `glass-outline-view` reads it. */
  children?: GlassTableRow[];
}

/** The direction of a sort. */
export type GlassTableSortDirection = 'ascending' | 'descending';

/** The sort of a table: the key of a column and a direction. */
export interface GlassTableSort {
  key: string;
  direction: GlassTableSortDirection;
}

/** The detail of the `glass-sort` event. */
export interface GlassSortEventDetail {
  /** The key of the column the user sorted by. */
  key: string;
  /** The direction the user asked for. */
  direction: GlassTableSortDirection;
}

/** How many rows can be selected. */
export type GlassTableSelection = 'none' | 'single' | 'multiple';

/** A row that is on screen: the row and where it stands in its level. A subclass that shows a tree fills in the level. */
export interface GlassTableRowInfo {
  /** The row. */
  readonly row: GlassTableRow;
  /** The level of the row, from 1. A flat table is all level 1. */
  readonly level: number;
  /** The number of rows at this level under the same parent (`aria-setsize`). */
  readonly setSize: number;
  /** The position of the row among them, from 1 (`aria-posinset`). */
  readonly position: number;
  /** For a row with children: whether they are shown. `undefined` for a row without children. */
  readonly expanded?: boolean;
}

/** The message of `valueMissing`, like the one a native `<select required>` shows. */
const REQUIRED_MESSAGE = 'Please select an item in the table.';

/** Native elements a user can operate: a click on them is theirs, not a click on the row. */
const NATIVE_CONTROLS = 'a[href], button, input, select, textarea, summary, label, [contenteditable]:not([contenteditable="false"])';

/** True when two lists hold the same strings in the same order. */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** The widths of the columns as {@link GlassTableCore} plans them (see the width model there). */
interface WidthPlan {
  /** The width of every column in px, within its limits. `undefined` for a column without a width while the table is not laid out. */
  readonly widths: ReadonlyMap<string, number | undefined>;
  /** The columns that share the room left: their `<col>` has no width, and the browser divides the room equally among them. */
  readonly sharing: ReadonlySet<string>;
  /** The inline size of the table in px, or `null` for the 100% of the stylesheet (only while a column shares the room). */
  readonly tableWidth: number | null;
}

/** A width within `[min, max]`. `max` is never below `min` here ({@link GlassTableCore} makes the min win). */
function clampWidth(width: number, min: number, max: number): number {
  return Math.min(Math.max(width, min), max);
}

/**
 * The common level `t` at which columns with these limits fill `room`: the sum of `clamp(t, min, max)` is `room`. The caller makes
 * sure that the minimums fit and the maximums do not (else every column is at a limit and there is no level). Bisection: the sum
 * grows with `t`.
 */
function waterLevel(room: number, limits: readonly { min: number; max: number }[]): number {
  const fill = (level: number) => limits.reduce((sum, { min, max }) => sum + clampWidth(level, min, max), 0);
  let low = 0;
  let high = room + limits.reduce((sum, { min, max }) => sum + min + (Number.isFinite(max) ? max : 0), 0);
  for (let step = 0; step < 60; step++) {
    const middle = (low + high) / 2;
    if (fill(middle) < room) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** How close (px) a level must come to a limit to count as at the limit: far below a pixel, far above rounding noise. */
const LIMIT_EPSILON = 0.01;

/** The value of the `table-column-min` token on both platforms (S16-a), for a table whose styles cannot be read (detached). */
const DEFAULT_COLUMN_MIN = 40;

/** What a sorted list remembers, so a render that does not change the sort does not sort again. */
interface SortedList {
  readonly key: string;
  readonly direction: GlassTableSortDirection;
  readonly locale: string;
  readonly result: readonly GlassTableRow[];
}

/**
 * The part of a table that has nothing to do with forms (B5, like `GlassListCore`): the columns, the sort, the resize handles,
 * the rows, the selection and the keyboard. It is abstract and has no tag. {@link GlassTableBase} adds the form value on top of
 * it (`glass-table`); `glass-outline-view` extends {@link GlassTableBase} and shows a tree in it.
 *
 * A subclass changes what the table shows through protected hooks: which rows are on screen and at which level
 * ({@link visibleRows}, {@link sortSiblings}), the role of the `<table>` ({@link tableRole}), whether the rows take focus
 * ({@link rowsFocusable}) and can be selected ({@link tableSelectable}), how a row and its first cell are drawn
 * ({@link renderRow}, {@link renderFirstCell}, {@link renderCell}), the keys of a row ({@link onRowKeydown}) and which clicks
 * are not selection clicks ({@link ignoreRowClick}).
 *
 * Everything below describes the table as `glass-table` shows it.
 *
 * The table is data driven (D: Q18): set `columns` and `rows` and the component renders a native `<table>` in its shadow
 * root, with a `<thead>` of `<th scope="col">` and a `<tbody>` of `<tr>` and `<td>`. Cells hold text (the value of
 * `row.cells[column.key]`). The table does not scroll: put it in a `glass-scroll-view`. The header is sticky.
 *
 * **Sorting.** A column with `sortable` has a native button in its header. Click, Enter or Space asks for a sort: unsorted
 * becomes ascending, ascending becomes descending, descending becomes ascending. The header of the sorted column has
 * `aria-sort` and a chevron (flipped for descending), and a visually hidden live region says "Sorted by Name, ascending". By P6 no
 * native event fits (`change` is the selection), so the table fires `glass-sort` before it applies the sort. When nobody cancels
 * it, the table sorts its rows itself (stable, numbers as numbers, text with `Intl.Collator` and `numeric`). When a listener
 * cancels it, only the sort state changes (the chevron and `aria-sort`) and the rows stay as they are: the app sorts and sets
 * `rows`. The table remembers the choice of the last user sort. Setting `sort`, `sortKey` or `sortDirection` from code fires
 * nothing and the table sorts its rows (unless the last user sort was cancelled).
 *
 * **Resizing.** Each column except a column with `resizable: false` has a handle at its inline end: a focusable
 * `role="separator"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax` in px (the `maxWidth`, else the room the table has: its
 * width minus the minimum of the other columns). In a disabled table the handles are out of the Tab order and `aria-disabled`. The handle is the shared resize helper
 * (S37-h): Left and Right change the width by 10 px (Shift: 50 px) towards the way the edge moves (mirrored in right-to-left text),
 * Home sets the smallest width, End the largest (the `maxWidth`; no limit without one), and a pointer drag follows the pointer. A double click or double tap resets the
 * width to the one of the column (a column without `width` goes back to the width it had at the first resize). The first resize gives every column its width in px (so a drag does not move the others), and
 * the table is then as wide as its columns. A column is never narrower than its `minWidth` nor wider than its `maxWidth`, also
 * on screen: when the columns cannot fill the table, the rest stays empty after the last column; when their minimums do not fit,
 * the table is wider than its box (put it in a `glass-scroll-view`). The widths changes fire no event, the `columns` you set are
 * never changed, and {@link columnWidths} reads the widths now.
 *
 * **Rows and selection.** Without `selection` the table is plain native table semantics (the APG sortable table): no row focus.
 * With `selection="single"` or `"multiple"` the `<table>` has `role="grid"` (`aria-multiselectable` for multiple), the rows are
 * `aria-selected`, and the body is one Tab stop with a roving tabindex. The keys and the pointer are the ones of `glass-list`
 * (S13-e): Up, Down, Home, End, PageUp and PageDown move; in a single table moving selects; in a multiple table Space toggles,
 * Shift with an arrow extends and Control or Command with A selects all; a click, Command click and Shift click work like
 * a macOS table. A click on a control inside a cell does not select (S13-m). A user change fires native `input` and then
 * `change`; setting `selectedIds` from code fires nothing. The selected row is the accent fill with white text, grey while the
 * table is not focused (S13-b).
 *
 * @cssstate selectable - The rows can be selected (`single` or `multiple`).
 * @cssstate resizing - A resize handle is being dragged.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). Lines are stronger.
 *
 * @csspart table - The native `<table>`.
 * @csspart head - The `<thead>`.
 * @csspart header - A header cell (`<th>`).
 * @csspart sort-button - The sort button in a header cell.
 * @csspart divider - A column resize handle (the separator).
 * @csspart body - The `<tbody>`.
 * @csspart row - A body row (`<tr>`).
 * @csspart cell - A body cell (`<td>`).
 * @csspart live - The visually hidden live region that announces a sort.
 *
 * @fires glass-sort - The user asked to sort by a column (click, Enter or Space on its header button). No native event fits: `change` is the selection (P6, P17). Cancelable: `preventDefault()` keeps the rows as they are and leaves the sorting to the app. `detail` is `{ key, direction }`.
 * @fires input - The user changed the selection. Native event, composed. Not fired when code sets the selection.
 * @fires change - The user committed a change of the selection. Native event. Not fired when code sets the selection.
 *
 * @attr {'none' | 'single' | 'multiple'} [selection='none'] - How many rows can be selected.
 * @attr {string} sort-key - The key of the sorted column. Mirrors `sort`.
 * @attr {'ascending' | 'descending'} sort-direction - The direction of the sort. Mirrors `sort`.
 * @attr {string} label - The accessible name of the table.
 * @attr {string} resize-label - The word before the column label in the name of a resize handle. Default `Resize`.
 * @attr {string} sorted-by-label - The start of the sort announcement. Default `Sorted by`.
 * @attr {string} ascending-label - The direction in the sort announcement. Default `ascending`.
 * @attr {string} descending-label - The direction in the sort announcement. Default `descending`.
 * @attr {'small' | 'medium' | 'large'} control-size - Row height (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export abstract class GlassTableCore extends GlassElement {
  /** The columns, in order. Plain data. The table never changes it. */
  @property({ attribute: false })
  accessor columns: readonly GlassTableColumn[] = [];

  /**
   * The rows, in the order you give. The table shows them sorted when `sort` is set and the last user sort was not cancelled. Treat the
   * rows as immutable: to change a cell, set a new `rows` array (the sorted result is remembered for the array).
   */
  @property({ attribute: false })
  accessor rows: readonly GlassTableRow[] = [];

  /** How many rows can be selected: `none` (a plain table), `single` or `multiple`. */
  @property({ reflect: true })
  accessor selection: GlassTableSelection = 'none';

  /** The sort: a column key and a direction, or `null`. The user changes it through `glass-sort`; setting it from code fires nothing. */
  @property({ attribute: false })
  accessor sort: GlassTableSort | null = null;

  /** The key of the sorted column. Mirrors `sort`: set one and the other follows. */
  @property({ attribute: 'sort-key', reflect: true })
  accessor sortKey: string | null = null;

  /** The direction of the sort. Mirrors `sort`. */
  @property({ attribute: 'sort-direction', reflect: true })
  accessor sortDirection: GlassTableSortDirection | null = null;

  /** The ids of the selected rows, in the order of the table. Set it to select from code: no event is fired. */
  @property({ attribute: false })
  accessor selectedIds: string[] = [];

  /** The accessible name of the table. `aria-label` and `aria-labelledby` on the host name it too, and win over `label`. */
  @property({ reflect: true })
  accessor label = '';

  /** The word before the column label in the accessible name of a resize handle. Default `Resize`. */
  @property({ attribute: 'resize-label' })
  accessor resizeLabel = '';

  /** The start of the sort announcement. Default `Sorted by`. */
  @property({ attribute: 'sorted-by-label' })
  accessor sortedByLabel = '';

  /** The word for ascending in the sort announcement. Default `ascending`. */
  @property({ attribute: 'ascending-label' })
  accessor ascendingLabel = '';

  /** The word for descending in the sort announcement. Default `descending`. */
  @property({ attribute: 'descending-label' })
  accessor descendingLabel = '';

  readonly #preferences = new GlassPreferencesController(this);
  readonly #resizers = new Map<string, ResizeHandleController>();
  /** The widths in px the user gave the columns (or the first resize froze). Never written into `columns`. */
  readonly #widths = new Map<string, number>();
  /** The width in px of a column without `width`, as it was at the first resize: what a double click gives back. */
  readonly #natural = new Map<string, number>();
  /** Keeps `aria-valuemax` of the handles (the room the table has) in step with the width of the table. */
  #sizeObserver: ResizeObserver | null = null;
  /** The width of the content box the `ResizeObserver` last reported (layout px, fractional), or `null`. */
  #observedRoom: number | null = null;
  /** The width of the column when a drag started, and the scale of the table on screen then (screen px per layout px). */
  #drag: { start: number; scale: number } | null = null;
  readonly #sorted = new WeakMap<readonly GlassTableRow[], SortedList>();
  #infos: readonly GlassTableRowInfo[] = [];
  /** False after a user sort that was cancelled: the app sorts the rows. */
  #selfSort = true;
  #announcement = '';
  #columnSignature = '';
  #idsWarned = false;
  /** The key of the column whose handle is being dragged, or `null`. */
  #resizingKey: string | null = null;

  readonly #listbox = new ListboxController(this, {
    items: () => this.#rowElements(),
    multiple: () => this.selection === 'multiple',
    isDisabled: (item) => item.getAttribute('aria-disabled') === 'true' || this.tableFormDisabled,
    isSelectable: () => this.tableSelectable,
    onSelectionChange: (selected) => this.#selectionChanged(selected),
    ignoreClick: (event) => this.ignoreRowClick(event),
  });

  constructor() {
    super();
    // Registered when the element is made, so before the listbox listener (added when it connects): a key a subclass uses is not read as a selection key.
    this.addEventListener('keydown', this.#onKeyDown);
    new GlassLabelController(this, () => this.renderRoot?.querySelector('table'), { fallbackName: () => this.label || null });
  }

  // --- Hooks of a subclass. The defaults are the ones of `glass-table`. ---

  /** True when the rows can be selected by the user. Default: `selection` is `single` or `multiple`. */
  protected get tableSelectable(): boolean {
    return this.selection === 'single' || this.selection === 'multiple';
  }

  /** True when the rows take focus (one Tab stop, roving tabindex, arrow keys). Default: the rows can be selected. A tree is always true. */
  protected get rowsFocusable(): boolean {
    return this.tableSelectable;
  }

  /** The role of the `<table>`: `grid` for a table with focusable rows, none (a plain table) otherwise. A tree is `treegrid`. */
  protected get tableRole(): 'grid' | 'treegrid' | null {
    return this.rowsFocusable ? 'grid' : null;
  }

  /** True while the table is disabled (it is a form control and a fieldset or `disabled` says so). Default: never. */
  protected get tableFormDisabled(): boolean {
    return false;
  }

  /** The roving focus controller of the rows. */
  protected get roving(): RovingFocusController {
    return this.#listbox.roving;
  }

  /** The rows that are on screen now, in order, as the last update found them. */
  protected get shownRows(): readonly GlassTableRowInfo[] {
    return this.#infos;
  }

  /**
   * The rows that are on screen, in order, with their level. Called once per update. Default: the rows, sorted when the table sorts
   * them, all at level 1. A tree walks `children` and leaves out what is collapsed.
   */
  protected visibleRows(): GlassTableRowInfo[] {
    const rows = this.sortSiblings(this.rows);
    return rows.map((row, index) => ({ row, level: 1, setSize: rows.length, position: index + 1 }));
  }

  /**
   * Sorts one list of siblings by `sort`, when the table sorts its own rows. Stable. Two numbers compare as numbers; everything else
   * compares as text with `Intl.Collator` (`numeric`, so "item 2" comes before "item 10"). The result is remembered for the list, so a
   * render that does not change the sort does not sort again. A tree calls it for every level.
   */
  protected sortSiblings(list: readonly GlassTableRow[]): readonly GlassTableRow[] {
    const sort = this.sort;
    if (!sort || !this.#selfSort || list.length < 2) return list;
    const locale = resolveLocale(this);
    const known = this.#sorted.get(list);
    if (known && known.key === sort.key && known.direction === sort.direction && known.locale === locale) return known.result;
    const collator = new Intl.Collator(locale, { numeric: true });
    const sign = sort.direction === 'descending' ? -1 : 1;
    const result = [...list].sort((a, b) => {
      const x = a.cells[sort.key];
      const y = b.cells[sort.key];
      const order = typeof x === 'number' && typeof y === 'number' && !Number.isNaN(x) && !Number.isNaN(y) ? x - y : collator.compare(String(x ?? ''), String(y ?? ''));
      return order * sign;
    });
    this.#sorted.set(list, { key: sort.key, direction: sort.direction, locale, result });
    return result;
  }

  /** The text of a cell: the value in `row.cells`, as text. */
  protected cellText(row: GlassTableRow, column: GlassTableColumn): string {
    const value: unknown = row.cells[column.key];
    return value === undefined || value === null ? '' : String(value);
  }

  /** The ids of the rows the table has, which the selection may name. Default: the rows. A tree adds the rows below them. */
  protected knownRowIds(rows: readonly GlassTableRow[] = this.rows): Set<string> {
    return new Set(rows.map((row) => row.id));
  }

  /** A body row. A subclass wraps or replaces it; the keyboard needs `data-id` and the roving tabindex needs a `<tr>` in `<tbody>`. */
  protected renderRow(info: GlassTableRowInfo): TemplateResult {
    const { row } = info;
    const tree = this.tableRole === 'treegrid';
    const disabled = row.disabled === true || this.tableFormDisabled;
    return html`<tr
      part="row"
      data-id=${row.id}
      aria-disabled=${ifDefined(disabled ? 'true' : undefined)}
      aria-level=${ifDefined(tree ? info.level : undefined)}
      aria-setsize=${ifDefined(tree ? info.setSize : undefined)}
      aria-posinset=${ifDefined(tree ? info.position : undefined)}
      aria-expanded=${ifDefined(info.expanded === undefined ? undefined : String(info.expanded))}
    >${this.columns.map((column, index) => (index === 0 ? this.renderFirstCell(info, column) : this.renderCell(info, column)))}</tr>`;
  }

  /** The first cell of a row. Default: a plain cell. A tree adds the indent and the disclosure triangle. */
  protected renderFirstCell(info: GlassTableRowInfo, column: GlassTableColumn): TemplateResult {
    return this.renderCell(info, column);
  }

  /** A body cell with text. */
  protected renderCell(info: GlassTableRowInfo, column: GlassTableColumn): TemplateResult {
    return html`<td part="cell" data-align=${ifDefined(column.align)}>${this.cellText(info.row, column)}</td>`;
  }

  /**
   * A key went down in the table. Called before the selection keys of the listbox read it: a subclass that handles a key calls
   * `preventDefault()` and the listbox leaves it alone. Default: nothing.
   */
  protected onRowKeydown(_event: KeyboardEvent): void {}

  /**
   * True for a click that is not a selection click: one on a control inside the row. Default: a native control (button, link, input,
   * select, textarea, summary, label, editable text) between the target and the row.
   */
  protected ignoreRowClick(event: Event): boolean {
    for (const node of event.composedPath()) {
      if (node instanceof HTMLTableRowElement) return false;
      if (node instanceof Element && node.matches(NATIVE_CONTROLS)) return true;
    }
    return false;
  }

  /** The selection changed or the table was updated: the form sends its value and checks its validity. Default: nothing. */
  protected tableChanged(): void {}

  /** Called when the selection was set from code outside an update (a form reset), before the form value is written. A tree drops hidden rows here. Default: nothing. */
  protected settleSelection(): void {}

  /**
   * A subclass changed the selection as the user's act (a key that moves focus, a row that closes over a selected child): `selectedIds`
   * follows, and a change fires native `input` and then `change`, like the selection keys do. Nothing happens when it is the same list.
   */
  protected selectByUser(ids: string[]): void {
    if (sameIds(ids, this.selectedIds)) return;
    this.selectedIds = ids;
    this.tableChanged();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** The `<tr>` of the row with this id, or `null` (not on screen). */
  protected rowElement(id: string): HTMLElement | null {
    return this.#rowElements().find((row) => row.dataset.id === id) ?? null;
  }

  /** The id of the row that has the roving tabindex (the row a key acts on), or `null`. */
  protected get activeRowId(): string | null {
    return this.roving.active?.dataset.id ?? null;
  }

  /** The id of the row an event came from, or `null` when it came from outside the rows. */
  protected rowIdOfEvent(event: Event): string | null {
    return this.roving.itemFromEvent(event)?.dataset.id ?? null;
  }

  /** Makes the row with this id the active row and, with `focus`, gives it DOM focus. */
  protected activateRow(id: string, { focus = true }: { focus?: boolean } = {}): void {
    const row = this.rowElement(id);
    if (row) this.roving.setActive(row, { focus });
  }

  /** Looks at the rows and the roving tabindex again. Call it after something changed that the table does not observe. */
  protected syncRows(): void {
    this.#listbox.sync();
  }

  // --- Public surface ---

  /**
   * The widths of the columns now, in px, by column key: what is on screen, rounded. Before the table is laid out, the planned width
   * (within `minWidth` and `maxWidth`); a column without a width has none yet. Read only: resizing never changes `columns`.
   */
  get columnWidths(): Record<string, number> {
    const widths: Record<string, number> = {};
    const plan = this.#plan();
    for (const column of this.columns) {
      const width = this.#measured(column.key) ?? plan.widths.get(column.key);
      if (width !== undefined) widths[column.key] = width;
    }
    return widths;
  }

  // --- Rendering ---

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // At the first update every property is "changed" from `undefined` to its initial value. A `sort` set before then wins; with no
    // `sort` the attributes are what the author wrote.
    const attributesFirst = !this.hasUpdated && this.sort === null;
    if (changed.has('sort') && !attributesFirst) {
      // `sort` is the source: the attributes follow it.
      this.sortKey = this.sort?.key ?? null;
      this.sortDirection = this.sort?.direction ?? null;
    } else if (changed.has('sortKey') || changed.has('sortDirection')) {
      const key = this.sortKey;
      const direction: GlassTableSortDirection = this.sortDirection === 'descending' ? 'descending' : 'ascending';
      if (!key) {
        if (this.sort) this.sort = null;
      } else if (this.sort?.key !== key || this.sort.direction !== direction) {
        this.sort = { key, direction };
      }
    }
    if (changed.has('columns')) this.#columnsChanged();
    if (changed.has('rows')) {
      this.#checkIds();
      // Like `glass-list`: a row that is gone leaves the selection (no event: this is a change from code), also when every row is
      // gone (the list reads its selection from its rows, so none is left). Not at the first update, where rows may still come
      // after the selection. An id set while the rows are empty (it is not the id of a row that went) waits for its rows, like a
      // value set on `glass-list` before its rows are there, and is checked when rows come.
      const before = changed.get('rows') as readonly GlassTableRow[] | undefined;
      if (this.hasUpdated && this.rows.length === 0 && before && before.length > 0 && this.selectedIds.length > 0) {
        const gone = this.knownRowIds(before);
        if (this.selectedIds.some((id) => gone.has(id))) this.selectedIds = this.selectedIds.filter((id) => !gone.has(id));
      } else if (this.hasUpdated && this.rows.length > 0 && this.selectedIds.length > 0) {
        const known = this.knownRowIds();
        if (this.selectedIds.some((id) => !known.has(id))) this.selectedIds = this.selectedIds.filter((id) => known.has(id));
      }
    }
    if ((changed.has('selectedIds') || changed.has('selection')) && this.selection === 'single' && this.selectedIds.length > 1) {
      this.selectedIds = this.selectedIds.slice(0, 1);
    }
    this.setCustomState('selectable', this.tableSelectable);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.#pruneResizers();
    for (const column of this.columns) if (column.resizable !== false) this.#ensureResizer(column.key);
    this.#infos = this.visibleRows();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The resize controllers were disposed at the disconnect: render again to make them.
    if (this.hasUpdated && this.#resizers.size === 0) this.requestUpdate();
    if (typeof ResizeObserver !== 'undefined') {
      this.#sizeObserver = new ResizeObserver((entries) => {
        // The room changed (or the table was laid out for the first time): the width model plans again. `contentRect` is the layout
        // size, exact to the fraction of a px, and a transform of an ancestor does not change it.
        const entry = entries[entries.length - 1];
        if (entry) this.#observedRoom = entry.contentRect.width;
        this.#applyWidths();
        this.#syncHandles();
      });
      this.#sizeObserver.observe(this);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#sizeObserver?.disconnect();
    this.#sizeObserver = null;
    this.#observedRoom = null;
    this.#disposeResizers(() => false);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#applyWidths();
    this.#syncHandles();
    this.#applySelection(changed);
    this.tableChanged();
  }

  protected override render(): TemplateResult {
    const role = this.tableRole;
    const multiple = this.tableSelectable && this.selection === 'multiple';
    // No white space between the tags: a stray text node would be one more thing to lay out.
    return html`<table
        class="table"
        part="table"
        role=${ifDefined(role ?? undefined)}
        aria-multiselectable=${ifDefined(multiple ? 'true' : undefined)}
        aria-disabled=${ifDefined(this.tableFormDisabled ? 'true' : undefined)}
      ><colgroup>${this.columns.map((column) => html`<col data-key=${column.key} />`)}</colgroup><thead part="head"><tr>${this.columns.map((column) => this.#renderHeader(column))}</tr></thead><tbody part="body">${repeat(
        this.#infos,
        (info) => info.row.id,
        (info) => this.renderRow(info),
      )}</tbody></table><div class="live" part="live" aria-live="polite" aria-atomic="true">${this.#announcement}</div>`;
  }

  #renderHeader(column: GlassTableColumn): TemplateResult {
    const sorted = this.sort?.key === column.key ? this.sort.direction : undefined;
    const disabled = this.tableFormDisabled;
    const content = column.sortable
      ? html`<button class="sort" part="sort-button" type="button" ?disabled=${disabled} @click=${() => this.#requestSort(column)}><span class="label">${column.label}</span><svg class="indicator" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 15l6-6l6 6"></path></svg></button>`
      : html`<span class="label">${column.label}</span>`;
    const resizer = column.resizable === false ? undefined : this.#resizers.get(column.key);
    const handle = resizer
      ? html`<div
          part="divider"
          role="separator"
          aria-orientation="vertical"
          aria-label=${`${this.resizeLabel || DEFAULT_RESIZE_LABEL} ${column.label}`}
          data-key=${column.key}
          tabindex=${disabled ? '-1' : '0'}
          aria-disabled=${ifDefined(disabled ? 'true' : undefined)}
          @keydown=${resizer.keydown}
          @dblclick=${resizer.dblclick}
          @pointerdown=${resizer.pointerdown}
          @pointerup=${resizer.pointerup}
          @pointercancel=${resizer.pointercancel}
        ></div>`
      : nothing;
    // `aria-label`: the name of a header is its label only. Without it the name from content would add the name of the resize handle inside.
    return html`<th part="header" scope="col" data-key=${column.key} data-align=${ifDefined(column.align)} aria-sort=${ifDefined(sorted)} aria-label=${column.label}>${content}${handle}</th>`;
  }

  // --- Sorting ---

  /** The user asked to sort by a column: `glass-sort` fires first, then the sort state (and the rows, unless cancelled) change. */
  #requestSort(column: GlassTableColumn): void {
    if (this.tableFormDisabled) return;
    const current = this.sort?.key === column.key ? this.sort.direction : null;
    const direction: GlassTableSortDirection = current === 'ascending' ? 'descending' : 'ascending';
    const detail: GlassSortEventDetail = { key: column.key, direction };
    const proceed = this.dispatchEvent(new CustomEvent<GlassSortEventDetail>('glass-sort', { bubbles: true, composed: true, cancelable: true, detail }));
    this.#selfSort = proceed;
    this.sort = { key: column.key, direction };
    const word = direction === 'ascending' ? this.ascendingLabel || DEFAULT_ASCENDING_LABEL : this.descendingLabel || DEFAULT_DESCENDING_LABEL;
    this.#announcement = `${this.sortedByLabel || DEFAULT_SORTED_BY_LABEL} ${column.label}, ${word}`;
    this.requestUpdate();
  }

  // --- Columns and widths ---

  /** New columns: a different set of keys starts the widths over. */
  #columnsChanged(): void {
    const signature = this.columns.map((column) => column.key).join('\u0000');
    if (signature === this.#columnSignature) return;
    this.#columnSignature = signature;
    this.#widths.clear();
    this.#natural.clear();
  }

  /** Warns once when two rows share an id: the selection and the keyboard name rows by id. */
  #checkIds(): void {
    if (this.#idsWarned) return;
    const seen = new Set<string>();
    const walk = (rows: readonly GlassTableRow[]): boolean => rows.some((row) => seen.size === seen.add(row.id).size || walk(row.children ?? []));
    if (walk(this.rows)) {
      this.#idsWarned = true;
      devWarn(`<${this.localName}> has rows with the same id. Row ids must be unique: the selection and the keyboard use them.`);
    }
  }

  #th(key: string): HTMLElement | null {
    for (const th of this.renderRoot?.querySelectorAll<HTMLElement>('th[data-key]') ?? []) if (th.dataset.key === key) return th;
    return null;
  }

  #handle(key: string): HTMLElement | null {
    for (const handle of this.renderRoot?.querySelectorAll<HTMLElement>('[part="divider"][data-key]') ?? []) if (handle.dataset.key === key) return handle;
    return null;
  }

  #column(key: string): GlassTableColumn | undefined {
    return this.columns.find((column) => column.key === key);
  }

  /**
   * The layout width of the header cell, in whole px, or `undefined` when the table is not laid out. `offsetWidth`, not the box on
   * screen: a scaled ancestor (a popover that opens at 0.9) does not change it.
   */
  #measured(key: string): number | undefined {
    const width = this.#th(key)?.offsetWidth;
    return width ? width : undefined;
  }

  /** Screen px per layout px of the table (below 1 under a scaled ancestor), 1 when it cannot be told. */
  #scale(): number {
    const layout = this.offsetWidth;
    const scale = layout > 0 ? this.getBoundingClientRect().width / layout : 1;
    return Number.isFinite(scale) && scale > 0.01 ? scale : 1;
  }

  /** The width of a column now, in whole px: on screen, else as planned, else 0. */
  #currentWidth(key: string): number {
    const measured = this.#measured(key);
    if (measured !== undefined) return measured;
    const planned = this.#plan().widths.get(key);
    return planned === undefined ? 0 : Math.round(planned);
  }

  /** The `table-column-min` token in px, else its default (a detached table has no styles to read it from). */
  #tokenMin(): number {
    const token = parseFloat(getComputedStyle(this).getPropertyValue('--glass-size-table-column-min'));
    return Number.isFinite(token) ? token : DEFAULT_COLUMN_MIN;
  }

  /** The smallest width of a column: its `minWidth`, else the minimum token. */
  #minWidth(key: string, tokenMin?: number): number {
    const own = this.#column(key)?.minWidth;
    if (typeof own === 'number' && Number.isFinite(own)) return own;
    return tokenMin ?? this.#tokenMin();
  }

  /** The largest width of a column: its `maxWidth` (never below its minimum: the minimum wins), else no limit (`Infinity`: the End key does nothing then). */
  #maxWidth(key: string, min = this.#minWidth(key)): number {
    const own = this.#column(key)?.maxWidth;
    if (typeof own === 'number' && Number.isFinite(own)) return Math.max(own, min);
    return Number.POSITIVE_INFINITY;
  }

  /** A width for this column within its limits (the minimum wins over the maximum). */
  #clamp(key: string, width: number): number {
    const min = this.#minWidth(key);
    return clampWidth(width, min, this.#maxWidth(key, min));
  }

  /** Makes the resize controller of a column key, once. {@link #pruneResizers} removes the ones of keys that are gone. */
  #ensureResizer(key: string): void {
    if (this.#resizers.has(key)) return;
    this.#resizers.set(
      key,
      new ResizeHandleController(this, {
        handle: () => this.#handle(key),
        edge: () => 'trailing',
        width: () => this.#currentWidth(key),
        min: () => this.#minWidth(key),
        max: () => this.#maxWidth(key),
        setWidth: (width) => this.#setWidth(key, width),
        // The pointer moves in screen px, the width is in layout px: under a scaled ancestor the move is divided by the scale, so the
        // edge stays under the pointer. Keys move in layout px and do not pass here.
        onMove: (wanted) => {
          const drag = this.#drag;
          this.#setWidth(key, drag ? drag.start + (wanted - drag.start) / drag.scale : wanted);
        },
        reset: () => this.#resetWidth(key),
        onStart: () => {
          this.#drag = { start: this.#currentWidth(key), scale: this.#scale() };
          this.#resizingKey = key;
          this.setCustomState('resizing', true);
        },
        onEnd: () => this.#endResizing(key),
        onCancel: () => this.#endResizing(key),
      }),
    );
  }

  /** The drag of this column ended (or was cancelled): the `resizing` state goes. */
  #endResizing(key: string): void {
    if (this.#resizingKey !== key) return;
    this.#resizingKey = null;
    this.#drag = null;
    this.setCustomState('resizing', false);
  }

  /** Disposes the resize controllers of the keys that `keep` does not keep. */
  #disposeResizers(keep: (key: string) => boolean): void {
    for (const [key, resizer] of this.#resizers) {
      if (keep(key)) continue;
      resizer.dispose();
      this.#resizers.delete(key);
      // A drag that was cut short does not call `onEnd`: the column went away, so the state goes. A drag of a column that stays keeps it.
      this.#endResizing(key);
    }
  }

  /** Disposes the controllers of columns that are gone or no longer resizable. */
  #pruneResizers(): void {
    this.#disposeResizers((key) => this.#column(key)?.resizable !== false && this.#column(key) !== undefined);
  }

  /**
   * Gives every column its width in px, so changing one column does not move the others. The planned width, not a measured one: it
   * keeps the fraction of a column that shares the room (two columns in 301px are 150.5 each), so the frozen widths never add up to
   * more than the room.
   */
  #freezeWidths(): void {
    const plan = this.#plan();
    for (const column of this.columns) {
      if (this.#widths.has(column.key)) continue;
      const width = plan.widths.get(column.key);
      if (width === undefined) continue;
      this.#widths.set(column.key, width);
      // A column without `width` has nothing to go back to once the others are fixed: it goes back to what it had now.
      if (column.width === undefined && !this.#natural.has(column.key)) this.#natural.set(column.key, this.#clamp(column.key, width));
    }
  }

  /** Sets the width of a column, rounded to a whole px and clamped to its minimum and maximum. */
  #setWidth(key: string, wanted: number): void {
    if (this.tableFormDisabled || !Number.isFinite(wanted)) return;
    const next = this.#clamp(key, Math.round(wanted));
    this.#freezeWidths();
    if (this.#widths.get(key) === next) return;
    this.#widths.set(key, next);
    this.#applyWidths();
    this.#syncHandles();
  }

  /** Back to the width of the column (a double click or double tap on the handle). */
  #resetWidth(key: string): void {
    if (this.tableFormDisabled) return;
    const natural = this.#column(key)?.width === undefined ? this.#natural.get(key) : undefined;
    if (natural !== undefined) this.#widths.set(key, natural);
    else this.#widths.delete(key);
    this.#applyWidths();
    this.#syncHandles();
  }

  /*
   * The width model. {@link #plan} is the one place that decides the width of every column; `#applyWidths` writes it, everything
   * else (the handles, `columnWidths`, the first resize) reads the plan or what is on screen.
   *
   * Invariants, after every update, resize of the table, key, drag and reset:
   * 1. Every column: min <= rendered width <= max. min is `minWidth`, else the `table-column-min` token; max is `maxWidth`, else
   *    none. When min > max, min wins (`#maxWidth` never returns less than the min).
   * 2. Every handle: aria-valuemin <= aria-valuenow <= aria-valuemax, all whole px, and aria-valuenow is the rendered width (the
   *    layout width of the header cell), not the width asked for.
   * Every size in the model is a layout size (`clientWidth`, `offsetWidth`, the observer's `contentRect`), never the box on screen,
   * which a scaled ancestor shrinks. Only a pointer drag moves in screen px; it is divided by the scale of the table.
   * Widths are kept fractional (the first resize freezes the planned widths, not rounded ones), so they never add up to more than
   * the room; a key or a drag sets a whole px.
   * 3. The rendered width is what the browser lays out. The table has `table-layout: fixed` and `inline-size: 100%`: the browser
   *    hands width the table has beyond its `<col>` widths to the columns, past any `maxWidth`. So a `<col>` without a width (that
   *    takes such spare width) exists only while its column is between its limits; when no column is, the table is exactly as wide
   *    as its columns, in px, and the rest of the box stays empty after the last column (like a macOS table). The header line, the
   *    row lines and the selection end with the last column; logical properties keep that at the inline end in right-to-left text,
   *    and the header stays sticky.
   *
   * The plan: a column with a width (the user's, else `width`) takes it, within its limits. The columns without one share the room
   * that is left (the content box of the host minus those widths) like water: every one at the same level `t`, each held within its
   * limits. A column held at a limit gets that width in its `<col>`; the others (between their limits) get no `<col>` width, and the
   * browser divides the rest equally among them, which is the level `t`. When the minimums do not fit, every such column is at its
   * minimum and the table is wider than its box. Before the host is laid out the room is unknown: those columns have no width yet,
   * and the `ResizeObserver` plans again once it is laid out (and whenever its width changes).
   */

  /**
   * The inline size of the content box of the host in layout px, or `null` while it is not laid out. Layout sizes only: the box on
   * screen shrinks under a scaled ancestor (a popover opens at 0.9), and no `ResizeObserver` runs when the scale goes back to 1. The
   * size the observer reported is exact to the fraction of a px; it is used while it agrees with `clientWidth` (whole px), which is
   * current at once when the observer has not run yet.
   */
  #room(): number | null {
    if (!this.isConnected || this.getClientRects().length === 0) return null;
    const style = getComputedStyle(this);
    const now = this.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    const observed = this.#observedRoom;
    return observed !== null && Math.abs(observed - now) < 1 ? observed : now;
  }

  /** The widths of the columns, by the width model above. */
  #plan(): WidthPlan {
    const tokenMin = this.#tokenMin();
    const widths = new Map<string, number | undefined>();
    const sharing = new Set<string>();
    const open: { key: string; min: number; max: number }[] = [];
    let fixed = 0;
    for (const column of this.columns) {
      const min = this.#minWidth(column.key, tokenMin);
      const max = this.#maxWidth(column.key, min);
      const own = this.#widths.get(column.key) ?? column.width;
      if (typeof own === 'number' && Number.isFinite(own)) {
        const width = clampWidth(own, min, max);
        widths.set(column.key, width);
        fixed += width;
      } else {
        open.push({ key: column.key, min, max });
      }
    }
    if (open.length === 0) return { widths, sharing, tableWidth: this.columns.length > 0 ? fixed : null };
    const room = this.#room();
    if (room === null) {
      for (const { key } of open) {
        widths.set(key, undefined);
        sharing.add(key);
      }
      return { widths, sharing, tableWidth: null };
    }
    const left = room - fixed;
    const mins = open.reduce((sum, { min }) => sum + min, 0);
    const maxes = open.reduce((sum, { max }) => sum + max, 0);
    // Every column at its minimum (they do not fit), at its maximum (they cannot fill the room), or the level between.
    const level = mins >= left ? Number.NEGATIVE_INFINITY : maxes <= left ? Number.POSITIVE_INFINITY : waterLevel(left, open);
    let total = fixed;
    for (const { key, min, max } of open) {
      if (level <= min + LIMIT_EPSILON || level >= max - LIMIT_EPSILON) {
        const width = level <= min + LIMIT_EPSILON ? min : max;
        widths.set(key, width);
        total += width;
      } else {
        widths.set(key, level);
        sharing.add(key);
      }
    }
    return { widths, sharing, tableWidth: sharing.size > 0 ? null : total };
  }

  /** Writes the plan: the widths into the `<col>` elements (none for a column that shares the room) and the width of the table. */
  #applyWidths(): void {
    const root = this.renderRoot;
    if (!root) return;
    const plan = this.#plan();
    for (const col of root.querySelectorAll<HTMLElement>('col[data-key]')) {
      const key = col.dataset.key ?? '';
      const width = plan.sharing.has(key) ? undefined : plan.widths.get(key);
      // glass-allow-value: the width of the column from the width model, a number of px
      col.style.inlineSize = width === undefined ? '' : `${width}px`;
    }
    const table = root.querySelector<HTMLElement>('table');
    // glass-allow-value: the table is as wide as the sum of its column widths, a number of px
    if (table) table.style.inlineSize = plan.tableWidth === null ? '' : `${plan.tableWidth}px`;
  }

  /**
   * Writes `aria-valuenow` (the layout width, whole px), `aria-valuemin` and `aria-valuemax` of every handle. All three are whole px:
   * the minimum rounds up and the maximum down (never below the minimum), and the value now is held between them, so a fractional
   * limit (`maxWidth: 150.6`) cannot put the rounded width out of order.
   */
  #syncHandles(): void {
    for (const handle of this.renderRoot?.querySelectorAll<HTMLElement>('[part="divider"][data-key]') ?? []) {
      const key = handle.dataset.key ?? '';
      const min = Math.ceil(this.#minWidth(key));
      const max = Math.max(Math.floor(this.#valueMax(key)), min);
      handle.setAttribute('aria-valuenow', String(clampWidth(this.#currentWidth(key), min, max)));
      handle.setAttribute('aria-valuemin', String(min));
      handle.setAttribute('aria-valuemax', String(max));
    }
  }

  /**
   * The largest width a screen reader is told, in px: the `maxWidth`, else the room the column has in the table (the room of the
   * width model, {@link #room}, minus the minimum of every other column, the way the split view tells the room that is left). Never
   * below the width now: a key can grow a column past the table, and a value above the maximum is out of range.
   */
  #valueMax(key: string): number {
    const max = this.#maxWidth(key);
    if (Number.isFinite(max)) return max;
    const others = this.columns.reduce((sum, column) => (column.key === key ? sum : sum + this.#minWidth(column.key)), 0);
    const room = Math.floor(this.#room() ?? 0) - others;
    return Math.max(room, this.#currentWidth(key), this.#minWidth(key));
  }

  // --- Rows, focus and selection ---

  /** The `<tr>` elements of the body, in order. None when the rows do not take focus: then the listbox does nothing. */
  #rowElements(): HTMLElement[] {
    if (!this.rowsFocusable) return [];
    return [...(this.renderRoot?.querySelectorAll<HTMLElement>('tbody > tr[data-id]') ?? [])];
  }

  /** The user changed the selection with the keyboard or the pointer: `selectedIds` follows. Rows that are not on screen keep their place. */
  #selectionChanged(selected: HTMLElement[]): void {
    const shown = new Set(this.#infos.map((info) => info.row.id));
    const kept = this.selection === 'multiple' ? this.selectedIds.filter((id) => !shown.has(id)) : [];
    const ids = [...kept, ...selected.map((row) => row.dataset.id ?? '')];
    if (sameIds(ids, this.selectedIds)) return;
    this.selectedIds = ids;
    this.tableChanged();
  }

  /** Writes `aria-selected` on the rows from `selectedIds` (the listbox reads that attribute as the selection), and puts the Tab stop on the selected row. */
  #applySelection(changed: PropertyValues): void {
    if (!this.tableSelectable) {
      // Selection went to `none`: no row is selected (the highlight reads `aria-selected`), and rows that do not take focus have no Tab stop.
      // Like `glass-list`: `selectedIds` and `value` keep their values (back to `single` shows them again), the form value is empty.
      if (changed.has('selection')) {
        for (const row of this.renderRoot?.querySelectorAll<HTMLElement>('tbody > tr[data-id]') ?? []) {
          row.removeAttribute('aria-selected');
          if (!this.rowsFocusable) row.removeAttribute('tabindex');
        }
      }
      return;
    }
    const wanted = new Set(this.selectedIds);
    const rows = this.#rowElements();
    for (const row of rows) row.setAttribute('aria-selected', String(wanted.has(row.dataset.id ?? '')));
    if ((changed.has('selectedIds') || changed.has('rows') || changed.has('selection')) && !this.matches(':focus-within')) {
      const selected = rows.find((row) => row.getAttribute('aria-selected') === 'true' && !this.roving.isDisabled(row));
      if (selected) this.roving.setActive(selected);
    }
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || isComposing(event)) return;
    this.onRowKeydown(event);
  };
}

/**
 * Base class of the tables that are form controls (B5): {@link GlassTableCore} plus the form value (`glass-table`).
 *
 * With a `name` a selectable table is a form control (D: Q19): it submits one entry per selected row (the id of the row, like a
 * `<select multiple>`), a form reset goes back to the selection the table had when it first rendered (or the `value` attribute),
 * `required` makes an empty selection invalid (`valueMissing`), and the selection is restored with the form state. `value` is the
 * id of the first selected row (empty when none); setting it selects that row. `selectedIds` is the whole selection.
 *
 * @attr {boolean} required - A selectable table needs a selected row for the form to be valid (`valueMissing`).
 */
export abstract class GlassTableBase extends FormAssociatedMixin(GlassTableCore) {
  /** A selectable table needs a selected row for the form to be valid (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  #customMessage = '';
  /** True while the table writes `value` itself (the mirror of the selection), so it is not read as a request to select. */
  #applying = false;
  #initialIds: string[] | null = null;

  protected override get tableFormDisabled(): boolean {
    return this.formDisabled;
  }

  /** Called by the browser on `form.reset()`: back to the selection the table had when it first rendered. */
  override formResetCallback(): void {
    this.#whileApplying(() => super.formResetCallback());
    const initial = this.#initialIds ?? (this.defaultValue ? [this.defaultValue] : []);
    // A row that is gone since is not selected again. While the rows are empty (a loading state) the selection waits for them, like
    // an id set while the rows are empty: the rows that come keep the ids they have and drop the others.
    const known = this.hasUpdated && this.rows.length > 0 ? this.knownRowIds() : null;
    this.selectedIds = known ? initial.filter((id) => known.has(id)) : [...initial];
    // A subclass settles the selection (an outline view hides rows) before the form value is written from it.
    this.settleSelection();
    this.tableChanged();
  }

  /** Called by the browser when it restores the form state (history navigation, autofill): the selected ids. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // Not `super`: it would write the state into `value`.
    if (typeof state !== 'string') return;
    try {
      const ids: unknown = JSON.parse(state);
      if (Array.isArray(ids)) this.selectedIds = ids.filter((id): id is string => typeof id === 'string');
    } catch {
      // A state this table did not write: nothing to restore.
    }
  }

  /** One entry per selected row, under the `name` of the table. */
  protected override formValue(): GlassFormValue {
    if (!this.name || !this.tableSelectable) return null;
    const data = new FormData();
    for (const id of this.selectedIds) data.append(this.name, id);
    return data;
  }

  protected override formState(): GlassFormValue {
    return JSON.stringify(this.selectedIds);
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

  protected override tableChanged(): void {
    // `value` is the first selected id.
    const first = this.selectedIds[0] ?? '';
    if (this.tableSelectable && first !== this.value) this.#whileApplying(() => (this.value = first));
    this.syncFormState();
  }

  /**
   * Reads `value` set from code as a request to select that row, and keeps the validity in step with `required` and `disabled`.
   * Lit calls this for every property change.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not while the base classes construct: the private fields do not exist yet.
    if (!(#initialIds in this)) return;
    if (name === 'value' && !this.#applying && this.hasUpdated) {
      const value = this.value;
      // The value of a multiple table is its first selected id: setting it back keeps the whole selection.
      if (this.selection === 'multiple' && value !== '' && this.selectedIds[0] === value) return;
      this.selectedIds = value === '' ? [] : [value];
    }
    if ((name === 'disabled' || name === 'required') && this.hasUpdated) this.#applyValidity();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (this.#initialIds === null) {
      // A `value` (the attribute, or a property set before the first update) is the selection when nothing else says so.
      if (this.selectedIds.length === 0 && this.value) this.selectedIds = [this.value];
      this.#initialIds = [...this.selectedIds];
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#applyValidity();
  }

  #whileApplying(action: () => void): void {
    this.#applying = true;
    try {
      action();
    } finally {
      this.#applying = false;
    }
  }

  /** True when a selected id names a row the table has. */
  #hasSelectedRow(): boolean {
    if (this.selectedIds.length === 0 || this.rows.length === 0) return false;
    const known = this.knownRowIds();
    return this.selectedIds.some((id) => known.has(id));
  }

  #applyValidity(): void {
    if (!this.hasUpdated) return;
    const flags: ValidityStateFlags = {};
    let message = '';
    if (this.#customMessage) {
      flags.customError = true;
      message = this.#customMessage;
    }
    // Like `glass-list`: only a selected row that exists counts. Ids that wait for their rows (the rows are empty) are submitted,
    // but `required` is not met until a row with one of them is there.
    if (this.required && this.tableSelectable && !this.formDisabled && !this.#hasSelectedRow()) {
      flags.valueMissing = true;
      message ||= REQUIRED_MESSAGE;
    }
    if (flags.customError || flags.valueMissing) this.internals.setValidity(flags, message, this.renderRoot?.querySelector('table') ?? undefined);
    else this.internals.setValidity({});
  }
}
