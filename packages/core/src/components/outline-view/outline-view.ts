import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassTableBase, type GlassTableColumn, type GlassTableRow, type GlassTableRowInfo } from '../../bases/table-base';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassDisclosureTriangle } from '../disclosure-triangle/disclosure-triangle';
import { outlineViewStyles } from './outline-view.styles';

/** True when the row has rows below it. */
function hasChildren(row: GlassTableRow): boolean {
  return (row.children?.length ?? 0) > 0;
}

/**
 * A table of rows that have rows below them (C3-07): the outline view of macOS. It is a {@link GlassTableBase} (`glass-table`) that
 * reads `children` of the rows: the columns, sorting, column resizing, selection, keyboard and form value of the table all hold, and
 * the rows can be opened and closed. Everything the table does is documented on {@link GlassTableBase}.
 *
 * - **Semantics.** The `<table>` has `role="treegrid"`. A row has `aria-level`, `aria-setsize` and `aria-posinset`, and a row with
 *   children has `aria-expanded`. The rows are always focusable (one Tab stop, roving focus), also without `selection`. Rows that
 *   are closed away are not rendered.
 * - **Opening.** The first column shows an indent of `--glass-size-outline-indent` per level and a `glass-disclosure-triangle` for a
 *   row with children. A click on the triangle opens or closes the row; it is not a Tab stop (the row is). `expandedIds` is the list
 *   of open rows: set it to open rows from code, or use `expand(id)`, `collapse(id)`, `toggle(id)`, `expandAll()` and
 *   `collapseAll()`. Opening and closing fires no event, from code or from the user (S16, our own choice: the state is in
 *   `expandedIds`, which the app reads).
 * - **Keys** (the APG treegrid, row mode). Right on a closed row opens it, on an open row moves to its first child. Left on an open
 *   row closes it, otherwise moves to the parent. Right and Left swap in right-to-left text. Enter opens or closes a row with
 *   children. `*` opens all siblings of the row. Up, Down, Home, End, PageUp and PageDown move, and the selection keys are the ones
 *   of the table. Closing a row that holds the focus of one of its descendants moves the focus to that row.
 * - **Sorting** sorts the siblings within each level; the tree stays as it is.
 * - **Motion.** The triangle turns with the glyph's own spring. Rows that appear because a row opened fade in (`enter`); under Reduce
 *   Motion that is the same fade, `motion="none"` shows them at once. Rows that go away because a row closed fade out (`exit`, a copy of the row stays until the fade ends;
 *   same rule). Closing a row over the selection: in a single outline the closed row becomes the selection, in a multiple one the hidden rows leave it.
 *
 * The outline view is a macOS pattern; both platforms draw it with the table look (on iOS the rows are as tall as a list row and the
 * indent per level is the 20 of the sidebar tree).
 *
 * @example
 * // const outline = document.querySelector('glass-outline-view');
 * // outline.columns = [{ key: 'name', label: 'Name', sortable: true }, { key: 'kind', label: 'Kind' }];
 * // outline.rows = [{ id: 'docs', cells: { name: 'Documents', kind: 'Folder' }, children: [{ id: 'a', cells: { name: 'Notes', kind: 'File' } }] }];
 * // outline.expandedIds = ['docs'];
 *
 * @tagname glass-outline-view
 *
 * @csspart toggle - The slot of the disclosure triangle in the first cell (also present, empty, in a row without children).
 *
 * The events (`glass-sort`, `input`, `change`) are the ones of {@link GlassTableBase}; the manifest lists them as inherited, and the
 * entry of `glass-sort` in `custom-events.json` is the one of `glass-table` (the manifest check matches an inherited event by name).
 */
export class GlassOutlineView extends GlassTableBase {
  static tagName = 'glass-outline-view';

  static override styles = outlineViewStyles;

  static dependencies = [GlassDisclosureTriangle];

  /** Rows fade in when a row opens (`enter`) and fade out when it closes (`exit`; Reduce Motion: the same fade, it is opacity only); a selection and a sort indicator fade (`state`). Nothing else moves: the triangle turns by itself. */
  static motion: MotionMap = { enter: { token: 'spring.snappy' }, exit: { token: 'spring.snappy' }, state: { token: 'spring.snappy' } };

  /** The ids of the open rows. Set it to open rows from code: no event is fired. Ids of rows that do not exist are ignored. */
  @property({ attribute: false })
  accessor expandedIds: string[] = [];

  readonly #motion = new MotionController(this);
  /** The parent id of every row that is on screen (`null` at the top level). */
  #parents = new Map<string, string | null>();
  /** The ids of the rows on screen that are disabled. */
  #disabled = new Set<string>();
  /** The ids that were on screen after the last update, to find the rows that a row opening brought. */
  #lastShown = new Set<string>();
  #hasShown = false;
  /** True after a form reset until the next update has settled the selection it gave back. */
  #resetPending = false;
  /** A row that was closed over the focus of one of its descendants: it takes the focus after the update. */
  #refocus: { id: string; focus: boolean } | null = null;
  /** Copies of the rows that a closing row takes away, to fade out after the update (`exit`). `after` is the id of the kept row they follow. */
  #leaving: { ghost: HTMLElement; id: string; after: string | null }[] = [];
  /** The copies that are on screen now, with the id of the row each one stands for. */
  readonly #ghosts = new Map<HTMLElement, string>();

  protected override get rowsFocusable(): boolean {
    return true;
  }

  protected override get tableRole(): 'treegrid' {
    return 'treegrid';
  }

  // --- Public surface ---

  /** Opens a row. A row without children, or one that is open already, is left as it is. No event is fired. */
  expand(id: string): void {
    if (this.expandedIds.includes(id)) return;
    this.expandedIds = [...this.expandedIds, id];
  }

  /** Closes a row. When it holds the focus of a descendant, the focus moves to the row. No event is fired. */
  collapse(id: string): void {
    this.#collapse(id, false);
  }

  /**
   * Closes a row. A selected row below it would be hidden: in a single outline the selection moves to the closed row, in a multiple
   * one the hidden rows are dropped from it (the way a macOS outline view does). A change the user asked for (`user`) fires `input`
   * and `change`; code fires nothing.
   */
  #collapse(id: string, user: boolean): void {
    if (!this.expandedIds.includes(id)) return;
    const active = this.activeRowId;
    // A disabled row cannot hold the focus or the selection: the nearest row above it that is enabled does.
    const target = this.#nearestEnabled(id);
    if (active && this.#isBelow(active, id) && target !== null) {
      this.#refocus = { id: target, focus: this.#hasFocusOn(active) };
    }
    const next = this.#selectionWithout((row) => this.#isBelow(row, id), target);
    // The state first, then the events: a listener of `input` or `change` sees the row closed.
    this.expandedIds = this.expandedIds.filter((open) => open !== id);
    if (!next) return;
    if (user) this.selectByUser(next);
    else this.selectedIds = next;
  }

  /**
   * The selection without the rows that `hidden` names (a single outline selects `parent` instead, and nothing when there is no
   * enabled row to take it), or `null` when none of them is selected.
   */
  #selectionWithout(hidden: (id: string) => boolean, parent: string | null): string[] | null {
    if (this.selection === 'none' || !this.selectedIds.some(hidden)) return null;
    if (this.selection === 'single') return parent === null ? [] : [parent];
    return this.selectedIds.filter((selected) => !hidden(selected));
  }

  /** The row itself, else the nearest row above it that is not disabled, or `null` when there is none. Rows on screen only. */
  #nearestEnabled(id: string): string | null {
    for (let at: string | null | undefined = id; at; at = this.#parents.get(at)) if (!this.#disabled.has(at)) return at;
    return null;
  }

  /** Opens a closed row and closes an open one. No event is fired. */
  toggle(id: string): void {
    if (this.expandedIds.includes(id)) this.collapse(id);
    else this.expand(id);
  }

  /** Like {@link toggle}, for a click or a key of the user: closing a row over the selection changes it with `input` and `change`. */
  #toggleByUser(id: string): void {
    if (this.expandedIds.includes(id)) this.#collapse(id, true);
    else this.expand(id);
  }

  /** Opens every row that has children, at every level. */
  expandAll(): void {
    const ids: string[] = [];
    const walk = (rows: readonly GlassTableRow[]): void => {
      for (const row of rows) {
        if (!hasChildren(row)) continue;
        ids.push(row.id);
        walk(row.children ?? []);
      }
    };
    walk(this.rows);
    this.expandedIds = ids;
  }

  /** Closes every row. When the focus is in a row below the top level, it moves to the top level row above it. */
  collapseAll(): void {
    const active = this.activeRowId;
    if (active && this.#parents.get(active)) {
      const top = this.#nearestEnabled(this.#topOf(active));
      if (top !== null) this.#refocus = { id: top, focus: this.#hasFocusOn(active) };
    }
    if (this.selection === 'single') {
      const selected = this.selectedIds[0];
      if (selected !== undefined && this.#parents.get(selected)) {
        const top = this.#nearestEnabled(this.#topOf(selected));
        this.selectedIds = top === null ? [] : [top];
      }
    } else if (this.selection === 'multiple') {
      this.selectedIds = this.selectedIds.filter((id) => !this.#parents.get(id));
    }
    this.expandedIds = [];
  }

  // --- Table hooks ---

  /** Walks the rows: a row is on screen when every row above it is open. The siblings of each level are sorted. */
  protected override visibleRows(): GlassTableRowInfo[] {
    const open = new Set(this.expandedIds);
    const shown: GlassTableRowInfo[] = [];
    const parents = new Map<string, string | null>();
    const disabled = new Set<string>();
    const walk = (list: readonly GlassTableRow[], level: number, parent: string | null): void => {
      const rows = this.sortSiblings(list);
      rows.forEach((row, index) => {
        const children = hasChildren(row);
        const expanded = children && open.has(row.id);
        parents.set(row.id, parent);
        if (row.disabled) disabled.add(row.id);
        shown.push({ row, level, setSize: rows.length, position: index + 1, expanded: children ? expanded : undefined });
        if (expanded) walk(row.children ?? [], level + 1, row.id);
      });
    };
    walk(this.rows, 1, null);
    this.#parents = parents;
    this.#disabled = disabled;
    return shown;
  }

  /** Every row of the tree, also the ones that are closed away. */
  protected override knownRowIds(rows: readonly GlassTableRow[] = this.rows): Set<string> {
    const ids = new Set<string>();
    const walk = (rows: readonly GlassTableRow[]): void => {
      for (const row of rows) {
        ids.add(row.id);
        walk(row.children ?? []);
      }
    };
    walk(rows);
    return ids;
  }

  /** The first cell: an indent of one step per level, then the triangle of a row with children (an empty slot of its size otherwise), then the text. */
  protected override renderFirstCell(info: GlassTableRowInfo, column: GlassTableColumn): TemplateResult {
    const { row } = info;
    const disclosable = info.expanded !== undefined;
    return html`<td part="cell" data-align=${ifDefined(column.align)}><div class="outline" style=${`--_glass-outline-level: ${info.level}`}><span
          class=${disclosable ? 'toggle operable' : 'toggle'}
          part="toggle"
          @click=${disclosable && !row.disabled && !this.tableFormDisabled ? () => this.#toggleByUser(row.id) : undefined}
        >${disclosable ? html`<glass-disclosure-triangle ?open=${info.expanded}></glass-disclosure-triangle>` : ''}</span><span class="text">${this.cellText(row, column)}</span></div></td>`;
  }

  /** A click on the triangle opens or closes the row: it is not a selection click. The empty space of a row without children is one. */
  protected override ignoreRowClick(event: Event): boolean {
    for (const node of event.composedPath()) {
      if (node instanceof HTMLTableRowElement) break;
      if (node instanceof Element && node.matches('.toggle.operable')) return true;
    }
    return super.ignoreRowClick(event);
  }

  /** The keys of a treegrid. The table calls this before the selection keys read the event: a key handled here is not a selection key. */
  protected override onRowKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || this.tableFormDisabled) return;
    const id = this.rowIdOfEvent(event);
    // Keys from inside a row (anything that is not the row itself) belong to that element.
    if (id === null || event.composedPath()[0] !== this.rowElement(id)) return;
    const index = this.shownRows.findIndex((info) => info.row.id === id);
    const info = this.shownRows[index];
    if (!info || info.row.disabled) return;
    const rtl = resolveDirection(this) === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === forward) {
      if (info.expanded === undefined) return;
      event.preventDefault();
      if (!info.expanded) this.expand(id);
      else {
        const next = this.shownRows[index + 1];
        if (next) this.#moveTo(next.row.id);
      }
    } else if (event.key === back) {
      if (info.expanded) {
        event.preventDefault();
        this.#collapse(id, true);
        return;
      }
      const parent = this.#parents.get(id);
      if (!parent) return;
      event.preventDefault();
      this.#moveTo(parent);
    } else if (event.key === 'Enter') {
      if (info.expanded === undefined) return;
      event.preventDefault();
      this.#toggleByUser(id);
    } else if (event.key === '*') {
      event.preventDefault();
      this.#expandSiblings(id);
    }
  }

  // --- Lifecycle ---

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.#settleHiddenRows(changed);
    // The rows are still the old ones in the DOM: copy those that are about to go, so they can fade out. Not for new data.
    this.#leaving = [];
    if (this.#hasShown && changed.has('expandedIds') && !changed.has('rows')) this.#copyLeavingRows();
  }

  /** A form reset gives the first selection back, which may be closed away by now: the next update settles it (S16-h). */
  override formResetCallback(): void {
    super.formResetCallback();
    this.#resetPending = true;
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const ghost of this.#ghosts.keys()) ghost.remove();
    this.#ghosts.clear();
  }

  /**
   * Holds S16-h for every way a row becomes hidden (`expandedIds` or `rows` set from code, not only a close): hidden selected rows leave
   * the selection (a single outline selects the nearest row that is on screen above), and a focus or Tab stop on a hidden row moves to
   * that row. No event: this is a change from code. Also removes the fading copies of rows that are on screen again.
   */
  #settleHiddenRows(changed: PropertyValues): void {
    const shown = new Set(this.shownRows.map((info) => info.row.id));
    for (const [ghost, id] of this.#ghosts) {
      if (!shown.has(id)) continue;
      ghost.remove();
      this.#ghosts.delete(ghost);
    }
    // Also when the selection mode changes (ids that stay while it is `none` come back with `single`), after a form reset (it gives
    // the first selection back) and at the first update (a `value` set before the first render).
    const reset = this.#resetPending;
    this.#resetPending = false;
    if (this.hasUpdated && !reset && !['expandedIds', 'rows', 'selection'].some((name) => changed.has(name))) return;
    const { hidden, visibleAbove } = this.#hiddenRows(shown);
    this.#dropHiddenSelection(hidden, visibleAbove);
    const active = this.activeRowId;
    if (active && hidden(active)) {
      const above = visibleAbove(active);
      if (above !== null) this.#refocus = { id: above, focus: this.#hasFocusOn(active) };
    }
  }

  /** Which rows are hidden (in the tree, closed away) and the nearest row above one that is on screen and not disabled (it refuses the focus), or `null`. */
  #hiddenRows(shown: ReadonlySet<string>): { hidden: (id: string) => boolean; visibleAbove: (id: string) => string | null } {
    const parents = new Map<string, string | null>();
    const disabled = new Set<string>();
    const walk = (rows: readonly GlassTableRow[], parent: string | null): void => {
      for (const row of rows) {
        parents.set(row.id, parent);
        if (row.disabled) disabled.add(row.id);
        walk(row.children ?? [], row.id);
      }
    };
    walk(this.rows, null);
    const hidden = (id: string): boolean => parents.has(id) && !shown.has(id);
    const visibleAbove = (id: string): string | null => {
      let at = parents.get(id) ?? null;
      while (at !== null && (!shown.has(at) || disabled.has(at))) at = parents.get(at) ?? null;
      return at;
    };
    return { hidden, visibleAbove };
  }

  #dropHiddenSelection(hidden: (id: string) => boolean, visibleAbove: (id: string) => string | null): void {
    if (this.selection === 'none' || !this.selectedIds.some(hidden)) return;
    if (this.selection === 'single') {
      const above = visibleAbove(this.selectedIds[0] ?? '');
      this.selectedIds = above === null ? [] : [above];
    } else {
      this.selectedIds = this.selectedIds.filter((id) => !hidden(id));
    }
  }

  /** A form reset gave the first selection back: hidden rows leave it now, so the form value written next is already right. */
  protected override settleSelection(): void {
    // Not rendered yet: there is no list of rows on screen, the first update settles it.
    if (!this.hasUpdated) return;
    const { hidden, visibleAbove } = this.#hiddenRows(new Set(this.shownRows.map((info) => info.row.id)));
    this.#dropHiddenSelection(hidden, visibleAbove);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#fadeOutLeaving();
    const refocus = this.#refocus;
    this.#refocus = null;
    if (refocus && this.rowElement(refocus.id)) this.activateRow(refocus.id, { focus: refocus.focus });
    const shown = new Set(this.shownRows.map((info) => info.row.id));
    // Only rows that a row opening brought fade in: not the first rows, not rows that new data brought.
    if (this.#hasShown && changed.has('expandedIds') && !changed.has('rows')) {
      for (const id of shown) {
        if (this.#lastShown.has(id)) continue;
        const target = this.rowElement(id);
        if (target) this.#fadeIn(target);
      }
    }
    this.#lastShown = shown;
    this.#hasShown = true;
  }

  // --- Internals ---

  /** True when DOM focus is on the row with this id. */
  #hasFocusOn(id: string): boolean {
    const focused = this.shadowRoot?.activeElement;
    return focused instanceof HTMLElement && focused.dataset.id === id;
  }

  /** The top level row above a row (the row itself at the top level). */
  #topOf(id: string): string {
    let top = id;
    for (let parent = this.#parents.get(top); parent; parent = this.#parents.get(top)) top = parent;
    return top;
  }

  /** Moves the focus to a row with a key of the user. In a single outline the selection follows the focus (S13-e). */
  #moveTo(id: string): void {
    this.activateRow(id);
    const info = this.shownRows.find((shown) => shown.row.id === id);
    if (this.selection === 'single' && info && !info.row.disabled) this.selectByUser([id]);
  }

  /** True when `id` is a descendant of `ancestor`. */
  #isBelow(id: string, ancestor: string): boolean {
    for (let parent = this.#parents.get(id); parent; parent = this.#parents.get(parent)) if (parent === ancestor) return true;
    return false;
  }

  /** Opens every row with children that shares the parent of this row. */
  #expandSiblings(id: string): void {
    const parent = this.#parents.get(id) ?? null;
    const ids = this.shownRows.filter((info) => info.expanded === false && (this.#parents.get(info.row.id) ?? null) === parent).map((info) => info.row.id);
    if (ids.length > 0) this.expandedIds = [...this.expandedIds, ...ids];
  }

  /** Copies the rows that are on screen now and not in the next render. The copies are inert, hidden from assistive technology and have no id. */
  #copyLeavingRows(): void {
    const next = new Set(this.shownRows.map((info) => info.row.id));
    let after: string | null = null;
    for (const row of this.renderRoot?.querySelectorAll<HTMLElement>('tbody > tr[data-id]') ?? []) {
      const id = row.dataset.id ?? '';
      if (next.has(id)) {
        after = id;
        continue;
      }
      const ghost = row.cloneNode(true) as HTMLElement;
      for (const name of ['data-id', 'tabindex', 'aria-selected', 'aria-level', 'aria-setsize', 'aria-posinset', 'aria-expanded']) ghost.removeAttribute(name);
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      this.#leaving.push({ ghost, id, after });
    }
  }

  /** Puts the copies where their rows were and fades them out (`exit`), then removes them. */
  #fadeOutLeaving(): void {
    const leaving = this.#leaving;
    this.#leaving = [];
    const tails = new Map<string | null, Element | null>();
    for (const { ghost, id, after } of leaving) {
      const tail = tails.get(after) ?? (after === null ? null : this.rowElement(after));
      if (tail) tail.after(ghost);
      else this.renderRoot?.querySelector('tbody')?.prepend(ghost);
      tails.set(after, ghost);
      this.#ghosts.set(ghost, id);
      void this.#motion.run('exit', { opacity: 0 }, { target: ghost, from: { opacity: 1 } }).then(() => {
        ghost.remove();
        this.#ghosts.delete(ghost);
      });
    }
  }

  #fadeIn(row: HTMLElement): void {
    void this.#motion.run('enter', { opacity: 1 }, { target: row, from: { opacity: 0 } }).then((done) => {
      // The inline opacity would hide the dimmed look of a disabled row.
      if (done) row.style.removeProperty('opacity');
    });
  }
}
