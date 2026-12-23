import { html, type PropertyValues, type TemplateResult } from 'lit';
import { GlassListBase } from '../../bases/list-base';
import type { GlassRowBase } from '../../bases/row-base';
import { resolveSetting } from '../../config/resolve';
import { isComposing } from '../../interaction/key-map';
import { resolveDirection } from '../../locale/resolve';
import { listStyles } from '../list/list.styles';
import { GlassTreeItem, type GlassTreeItemOwner } from '../tree-item/tree-item';
import { treeStyles } from './tree.styles';

/**
 * A tree of items in one column (C3-09, an extra): `glass-tree-item` children, with the items below an item as its children, to any
 * depth. Use `glass-outline-view` when the rows have more columns. It extends the List base (B5): the list style, the selection, the
 * keyboard of the rows and the form value are the ones of `glass-list` and are documented on {@link GlassListBase}. The tree does not
 * scroll: put a long one in a `glass-scroll-view`.
 *
 * - **Semantics.** The role is `tree`, the items are `treeitem`s with `aria-level`, `aria-setsize`, `aria-posinset` and, with children,
 *   `aria-expanded`. Name the tree with `aria-label` or `aria-labelledby`.
 * - **Opening.** An item is open when it has `expanded`. The user clicks its triangle (with Alt or Option: with everything below it) or
 *   uses the keys; code sets `expanded` or calls `expandAll()` and `collapseAll()`. It fires no event, like the outline view (S16-d).
 * - **Keys** (the APG tree view). Right opens a closed item, on an open one it moves to the first item below it. Left closes an open
 *   item, otherwise it moves to the item above it in the tree. Right and Left swap in right-to-left text. Enter opens or closes an item
 *   with children; `*` opens every item at the same level under the same parent. Up, Down, Home, End, PageUp and PageDown move over the
 *   items that are shown, and typing finds one. The tree is one Tab stop, also without `selection`.
 * - **Selection.** `none` (the default), `single` (it follows the focus, S13-e) or `multiple`. A change by the user fires the native
 *   `input` and then `change`. Closing an item over a selected one works like the outline view (S16-h): in a `single` tree the closed
 *   item becomes the selection, in a `multiple` one the hidden items leave it. By the user that fires the events, from code it does not.
 *   A hidden item that code selects is settled the same way.
 * - **Focus.** Closing an item that holds the focus below it moves the focus to that item.
 * - **Motion** (Q12). The items below open and close with their height and a fade; Reduce Motion only fades, `motion="none"` is instant.
 *
 * Native wrapping (D: Q18) is not possible: HTML has no tree.
 *
 * @example
 * // <glass-tree aria-label="Files" selection="single" name="file">
 * //   <glass-tree-item value="docs" expanded>Documents
 * //     <glass-tree-item value="notes">Notes</glass-tree-item>
 * //   </glass-tree-item>
 * //   <glass-tree-item value="readme">Readme</glass-tree-item>
 * // </glass-tree>
 *
 * @tagname glass-tree
 *
 * @slot - The `glass-tree-item` elements of the top level.
 *
 * @csspart box - The box around the items: rounded and filled when the list style is inset grouped.
 */
export class GlassTree extends GlassListBase implements GlassTreeItemOwner {
  static tagName = 'glass-tree';

  static override styles = [listStyles, treeStyles];

  /** @internal A setting on the tree (`motion`, `control-size`, ...) holds for its items too. */
  static slottedArea = true;

  /** The settings the items draw with, as of the last update. */
  #itemSettings: string | undefined;
  #settleQueued = false;
  #tabStopQueued = false;
  #changeQueued = false;

  constructor() {
    super();
    // Registered before the listbox listener of the base (added on connect): a key the tree uses is not read as a selection key.
    this.addEventListener('keydown', this.#onKeyDown);
    // Before the browser moves the focus for the press.
    this.addEventListener('mousedown', (event) => {
      const item = this.roving.itemFromEvent(event);
      if (item instanceof GlassTreeItem && !this.roving.isDisabled(item)) item._makeFocusable();
    });
  }

  protected override get rowTagName(): string {
    return GlassTreeItem.tagName;
  }

  protected override get sectionTagName(): string {
    // A tree has no sections: this tag never matches.
    return 'glass-tree-section';
  }

  // --- Public surface ---

  /** Opens every item that has children, at every level. No event is fired. */
  expandAll(): void {
    for (const item of this.#items()) if (item.items.length > 0) item.expanded = true;
  }

  /** Closes every item. When the focus is below the top level, it moves to the top level item above it. No event is fired. */
  collapseAll(): void {
    for (const item of this.#items()) item.expanded = false;
  }

  // --- The list base ---

  protected override applyContainerSemantics(): void {
    super.applyContainerSemantics();
    this.internals.role = 'tree';
  }

  /** Every item takes focus, also in a tree without selection. The ones that are closed away count as disabled ({@link listItemDisabled}). */
  protected override listboxItems(rows: readonly GlassRowBase[]): HTMLElement[] {
    return [...rows];
  }

  protected override listItemSelectable(_item: HTMLElement): boolean {
    return this.selection !== 'none';
  }

  protected override listItemDisabled(item: HTMLElement): boolean {
    return super.listItemDisabled(item) || !this.#isShown(item);
  }

  /** A click on the triangle opens or closes the item: it is not a selection click. The empty space of an item without children is one. */
  protected override ignoreListClick(event: Event): boolean {
    for (const node of event.composedPath()) {
      if (node instanceof GlassTreeItem) break;
      if (node instanceof Element && node.matches('.toggle.operable')) return true;
    }
    return super.ignoreListClick(event);
  }

  protected override listRefreshed(): void {
    this.#place();
    // A tree without selection has no listbox pass in the base: its Tab stop follows the items here.
    if (!this.listSelectable) this.syncListbox();
    this.#queueTabStop();
  }

  /**
   * An item takes the Tab stop only once it is rendered, which the items do after the tree and after the ones above them opened. When
   * they have, the Tab stop goes to the first selected item, unless the user is in the tree.
   */
  #queueTabStop(): void {
    if (this.#tabStopQueued) return;
    this.#tabStopQueued = true;
    void Promise.all(this.cachedRows.map((row) => row.updateComplete)).then(() => {
      this.#tabStopQueued = false;
      if (!this.isConnected) return;
      this.syncListbox();
      if (!this.listSelectable || this.matches(':focus-within')) return;
      const active = this.roving.active;
      if (active instanceof GlassTreeItem && this.isRowSelected(active)) return;
      const selected = this.cachedRows.find((row) => this.isRowSelected(row) && !this.roving.isDisabled(row));
      if (selected) this.roving.setActive(selected);
    });
  }

  protected override listChanged(): void {
    super.listChanged();
    // After the current task: code that selects an item and then opens the ones above it keeps its selection.
    if (this.#settleQueued || !this.#hasHiddenSelection()) return;
    this.#settleQueued = true;
    queueMicrotask(() => {
      this.#settleQueued = false;
      this.#settleSelection();
    });
  }

  /** The selection the items had when they connected comes back; an item of it that is closed away now is settled before the form reads the value. */
  override formResetCallback(): void {
    super.formResetCallback();
    this.#settleSelection();
  }

  /** A choice the browser restores may be below an item that is closed on the new page: the items above it open, so it is not lost. */
  override formStateRestoreCallback(state: string | File | FormData | null, mode: 'restore' | 'autocomplete'): void {
    super.formStateRestoreCallback(state, mode);
    for (const item of this.#items()) {
      if (!this.isRowSelected(item)) continue;
      for (let above = item.parentItem; above; above = above.parentItem) above.expanded = true;
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The items take these from the tree: they draw again when one changes.
    const settings = `${this.resolvedControlSize} ${resolveSetting(this, 'motion')}`;
    if (this.#itemSettings !== undefined && this.#itemSettings !== settings) for (const item of this.#items()) item.requestUpdate();
    this.#itemSettings = settings;
  }

  protected override render(): TemplateResult {
    return html`<div class="box" part="box"><slot></slot></div>`;
  }

  // --- The items ---

  #items(): GlassTreeItem[] {
    return this.rows.filter((row): row is GlassTreeItem => row instanceof GlassTreeItem);
  }

  /** True when every item above this one is open. */
  #isShown(item: Element): boolean {
    for (let above = item.parentElement; above && above !== this; above = above.parentElement) {
      if (above instanceof GlassTreeItem && !above.expanded) return false;
    }
    return true;
  }

  /** The item itself, else the nearest one above it, that is shown and not disabled, or `null`. */
  #nearestUsable(item: GlassTreeItem | null): GlassTreeItem | null {
    for (let at = item; at; at = at.parentItem) if (!at.disabled && this.#isShown(at)) return at;
    return null;
  }

  /** Tells every item its level and its place among its siblings, and which one is the last on screen (no line under it). */
  #place(): void {
    const items = this.#items();
    const siblings = new Map<Element | null, GlassTreeItem[]>();
    let last: GlassTreeItem | undefined;
    for (const item of items) {
      const list = siblings.get(item.parentElement);
      if (list) list.push(item);
      else siblings.set(item.parentElement, [item]);
      if (!item.hasAttribute('hidden') && this.#isShown(item)) last = item;
    }
    // Document order: the level of the item above is known when an item is reached.
    const levels = new Map<GlassTreeItem, number>();
    for (const list of siblings.values()) {
      list.forEach((item, index) => {
        const parent = item.parentItem;
        const level = parent ? (levels.get(parent) ?? 0) + 1 : 1;
        levels.set(item, level);
        item._setTreePosition(level, list.length, index + 1);
      });
    }
    for (const item of items) item._setLastVisible(item === last);
  }

  // --- Opening and closing ---

  /** @internal Called by an item when the user clicks its triangle. */
  treeItemToggled(item: GlassTreeItem, deep: boolean): void {
    // A press on the glyph focuses nothing in Chromium and WebKit (it is a shadow host that delegates its focus and has nothing to focus).
    this.roving.setActive(item, { focus: true });
    this.#setExpanded(item, !item.expanded, deep);
  }

  /** @internal Called by an item whose `expanded` changed. After an act of the user everything is settled already and this finds nothing to do. */
  treeItemExpandedChanged(item: GlassTreeItem): void {
    if (!item.expanded) this.#moveFocusOut(item);
    // The rest looks at every item: once for all the items that change in this task (`expandAll()`).
    if (this.#changeQueued) return;
    this.#changeQueued = true;
    queueMicrotask(() => {
      this.#changeQueued = false;
      this.#settleSelection();
      this.#place();
      this.#queueTabStop();
    });
  }

  /** Opens or closes an item for the user, with `deep` also every item below it. */
  #setExpanded(item: GlassTreeItem, expanded: boolean, deep = false): void {
    if (item.disabled || this.listFormDisabled || item.items.length === 0) return;
    if (deep) for (const below of item.querySelectorAll<GlassTreeItem>(GlassTreeItem.tagName)) if (below.items?.length) below.expanded = expanded;
    // The state first, then the events: a listener of `input` or `change` sees the item closed.
    item.expanded = expanded;
    if (!expanded) this.#moveFocusOut(item);
    this.#settleSelection(true);
  }

  /** An item closes: when the focus or the Tab stop is below it, it moves to the item (or the nearest usable one above it). */
  #moveFocusOut(item: GlassTreeItem): void {
    const active = this.roving.active;
    if (!active || active === item || !item.contains(active)) return;
    const focused = (this.getRootNode() as Document | ShadowRoot).activeElement;
    const target = this.#nearestUsable(item);
    if (target) this.roving.setActive(target, { focus: focused !== null && focused !== item && item.contains(focused) });
  }

  #hasHiddenSelection(): boolean {
    return this.listSelectable && this.cachedRows.some((row) => this.isRowSelected(row) && !this.#isShown(row));
  }

  /** Takes the items that are closed away out of the selection (S16-h): a `single` tree selects the nearest usable item above instead. */
  #settleSelection(user = false): void {
    if (!this.#hasHiddenSelection()) return;
    const selected = this.#items().filter((item) => this.isRowSelected(item));
    if (this.selection === 'multiple') {
      this.selectRows(selected.filter((item) => this.#isShown(item)), { user });
    } else {
      const above = this.#nearestUsable(selected[0] ?? null);
      this.selectRows(above ? [above] : [], { user });
    }
  }

  // --- The keyboard of the tree ---

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isComposing(event) || this.listFormDisabled) return;
    const item = this.roving.itemFromEvent(event);
    // Keys from a control inside an item belong to that control.
    if (!(item instanceof GlassTreeItem) || event.composedPath()[0] !== item || item.disabled) return;
    const parent = item.items.length > 0;
    const rtl = resolveDirection(this) === 'rtl';
    if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
      event.preventDefault();
      if (!parent) return;
      if (!item.expanded) this.#setExpanded(item, true);
      else this.#moveTo(this.#items().find((below) => below !== item && item.contains(below) && !this.roving.isDisabled(below)));
    } else if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      event.preventDefault();
      if (parent && item.expanded) this.#setExpanded(item, false);
      else this.#moveTo(this.#nearestUsable(item.parentItem));
    } else if (event.key === 'Enter' && parent) {
      event.preventDefault();
      this.#setExpanded(item, !item.expanded);
    } else if (event.key === '*') {
      event.preventDefault();
      for (const sibling of this.#items()) if (sibling.parentElement === item.parentElement) this.#setExpanded(sibling, true);
    }
  };

  /** Moves the focus for a key of the user. In a `single` tree the selection follows (S13-e). */
  #moveTo(item: GlassTreeItem | null | undefined): void {
    if (!item) return;
    this.roving.setActive(item, { focus: true });
    if (this.selection === 'single') this.selectRows([item], { user: true });
  }
}
