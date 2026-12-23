/**
 * Grid focus controller: roving tabindex over items laid out in two dimensions, arrow keys by row and column (G12b, S15).
 *
 * The tabindex, the active item, the skipping of items that cannot take focus and the upkeep when items come and go
 * are done by a {@link RovingFocusController} inside (disabled, `hidden`, `inert` and not rendered items are skipped for
 * focus but stay in the rows and the count). This controller adds the 2D part:
 *
 * - The columns are measured from the layout: the items that start at the same block start (`offsetTop`, the layout position,
 *   not where a slide or a scale draws the item) as the first item are the first row, so their number is the column count. A CSS grid of any width works (auto-fill, fixed columns, one row).
 *   Items without a layout box (`display: none`) are not part of the rows. Horizontal writing modes only.
 * - The rows are measured again when the host resizes (ResizeObserver), when the items change and on `refresh()`. After a
 *   change of style that moves items without resizing the host, call `refresh()`.
 * - Left and Right move along the row (flipped in RTL, through `key-map.ts`), Up and Down by column. Home and End go to the
 *   start and end of the row, Ctrl+Home and Ctrl+End to the first and last item. PageUp and PageDown move by the number of
 *   rows that are fully visible in the nearest scroll area ({@link PAGE_FALLBACK} rows when there is none). There is no wrap.
 * - A column beyond the length of a shorter last row goes to the last item of that row. A disabled item is skipped: the
 *   move continues in the same direction, and stays where it is when nothing is left.
 * - Keys with Alt or Meta, and an IME in composition, are left alone. The `onKeyDown` hook sees every key first (Alt+Arrow
 *   for a reorder, for example) and can take it.
 *
 * The controller fires no events of its own (D: P6). Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveDirection } from '../locale/resolve';
import { isComposing, navigationAction } from './key-map';
import { isItemDisabled, PAGE_FALLBACK, RovingFocusController } from './roving-focus';

/** Rects within this many px of each other count as the same line. */
const LINE_TOLERANCE = 1;

/** Options of {@link GridFocusController}. */
export interface GridFocusControllerOptions {
  /** The current items, in DOM (reading) order. Called fresh each time. */
  items: () => HTMLElement[];
  /** True for an item that cannot be focused by keys. Default: the `disabled` attribute or `aria-disabled="true"`. */
  isDisabled?: (item: HTMLElement) => boolean;
  /** Called each time the active item (the one in the Tab order) changes. */
  onActiveChange?: (item: HTMLElement | null) => void;
  /**
   * Called when the rows are different from the last time they were measured: the column count or which item sits in which row.
   * A collection assigns its items to the ARIA row elements here.
   */
  onRowsChange?: (rows: HTMLElement[][]) => void;
  /**
   * Sees every key that reaches an item before the grid moves focus, modifier keys included. Return `true` when the key is
   * handled: the grid then does nothing with it. `item` is the item the key came from.
   */
  onKeyDown?: (event: KeyboardEvent, item: HTMLElement) => boolean | void;
  /** When false, the controller does not handle keys itself and the owner calls {@link GridFocusController.move}. True by default. */
  handleKeys?: boolean;
}

/** A move of focus in the grid. */
export type GridMove = 'previous' | 'next' | 'up' | 'down' | 'rowStart' | 'rowEnd' | 'first' | 'last' | 'pageUp' | 'pageDown';

/**
 * Roving tabindex and arrow keys for a grid of items.
 * Create it in the component constructor: `readonly grid = new GridFocusController(this, { items })`.
 */
export class GridFocusController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: GridFocusControllerOptions;
  readonly #roving: RovingFocusController;
  #rows: HTMLElement[][] = [];
  #measured = false;
  #observer: ResizeObserver | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, options: GridFocusControllerOptions) {
    this.#host = host;
    this.#options = options;
    this.#roving = new RovingFocusController(host, {
      items: options.items,
      isDisabled: options.isDisabled ?? isItemDisabled,
      handleKeys: false,
      onActiveChange: options.onActiveChange,
      onSync: () => this.refresh(),
    });
    host.addController(this);
  }

  /** The item that is in the Tab order, or null when there is none. */
  get active(): HTMLElement | null {
    return this.#roving.active;
  }

  /** The number of columns: the items on the first row. 0 without items. */
  get columnCount(): number {
    return this.rows()[0]?.length ?? 0;
  }

  /**
   * The items in visual rows, in order. Every row has `columnCount` items except the last, which may have fewer. Items that are
   * not rendered are left out. The rows are measured when needed and kept until the layout or the items change.
   */
  rows(): HTMLElement[][] {
    if (!this.#measured) this.#measure();
    return this.#rows;
  }

  /** True when the item cannot take focus: it is disabled, `hidden`, `inert` or not rendered. */
  isDisabled(item: HTMLElement): boolean {
    return this.#roving.isDisabled(item);
  }

  /** The item an event came from, found through the composed path. */
  itemFromEvent(event: Event): HTMLElement | null {
    return this.#roving.itemFromEvent(event);
  }

  /** Applies the roving tabindex again and measures the rows again. Call it after the items or their layout changed. */
  sync(): void {
    this.#roving.sync();
  }

  /** Measures the rows again and calls `onRowsChange` when they are different. */
  refresh(): void {
    const before = this.#rows;
    const had = this.#measured;
    this.#measure();
    if (!had || !sameRows(before, this.#rows)) this.#options.onRowsChange?.(this.#rows);
  }

  /** Makes an item the active one (the Tab stop) and focuses it. An item that cannot take focus is ignored. */
  focusItem(item: HTMLElement): void {
    if (this.isDisabled(item)) return;
    this.#roving.setActive(item, { focus: true });
  }

  /** Makes an item the active one without moving focus. */
  setActive(item: HTMLElement | null): void {
    this.#roving.setActive(item);
  }

  /**
   * Moves focus from the active item (or the focused one) and returns the item that has focus now, or null when there is none.
   * `previous` and `next` follow the reading order along the row (the key handling maps Left and Right to them, flipped in RTL).
   * A move that has nowhere to go leaves focus where it is and returns that item.
   */
  move(move: GridMove, from: HTMLElement | null = this.active): HTMLElement | null {
    const rows = this.rows();
    if (rows.length === 0) return null;
    const start = from && rows.some((row) => row.includes(from)) ? from : this.#firstUsable(rows);
    if (!start) return null;
    if (start !== from) {
      this.focusItem(start);
      return start;
    }
    const target = this.#target(rows, start, move);
    if (target && target !== start) this.focusItem(target);
    return target ?? start;
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    if (this.#options.handleKeys !== false) this.#host.addEventListener('keydown', this.#onKeyDown);
    if (typeof ResizeObserver !== 'undefined') {
      this.#observer ??= new ResizeObserver(() => this.refresh());
      this.#observer.observe(this.#host);
    }
  }

  /** Lit lifecycle: removes every listener. */
  hostDisconnected(): void {
    this.#host.removeEventListener('keydown', this.#onKeyDown);
    this.#observer?.disconnect();
    this.#measured = false;
  }

  /** Groups the items into rows by their block start. */
  #measure(): void {
    const items = this.#options.items().filter((item) => item.getClientRects().length > 0);
    this.#measured = this.#host.isConnected;
    if (items.length === 0) {
      this.#rows = [];
      return;
    }
    // The layout position (`offsetTop`), not where an item is drawn: a slide, a lift or a scale must not change the rows.
    const top = items[0]!.offsetTop;
    let columns = 1;
    while (columns < items.length && Math.abs(items[columns]!.offsetTop - top) <= LINE_TOLERANCE) columns++;
    const rows: HTMLElement[][] = [];
    for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
    this.#rows = rows;
  }

  #firstUsable(rows: HTMLElement[][]): HTMLElement | undefined {
    return rows.flat().find((item) => !this.isDisabled(item));
  }

  /** The item a move ends on, or undefined when nothing is usable. */
  #target(rows: HTMLElement[][], from: HTMLElement, move: GridMove): HTMLElement | undefined {
    const r = rows.findIndex((row) => row.includes(from));
    const row = rows[r]!;
    const c = row.indexOf(from);
    const usable = (item: HTMLElement | undefined): item is HTMLElement => !!item && !this.isDisabled(item);
    switch (move) {
      case 'previous':
        return row.slice(0, c).reverse().find(usable);
      case 'next':
        return row.slice(c + 1).find(usable);
      case 'rowStart':
        return row.find(usable);
      case 'rowEnd':
        return [...row].reverse().find(usable);
      case 'first':
        return rows.flat().find(usable);
      case 'last':
        return rows.flat().reverse().find(usable);
      case 'up':
      case 'down':
        return this.#vertical(rows, r, c, move === 'down' ? 1 : -1, 1, usable);
      default:
        return this.#vertical(rows, r, c, move === 'pageDown' ? 1 : -1, this.#pageRows(rows, from), usable);
    }
  }

  /**
   * The item `distance` rows away in a direction, in the same column (the last item of a shorter row). When it is disabled the
   * move keeps going in its direction to the last row; a page move then steps back toward the start row. The start itself is not a
   * target: `undefined` means stay.
   */
  #vertical(
    rows: HTMLElement[][],
    r: number,
    c: number,
    direction: 1 | -1,
    distance: number,
    usable: (item: HTMLElement | undefined) => item is HTMLElement,
  ): HTMLElement | undefined {
    const end = Math.min(Math.max(r + direction * distance, 0), rows.length - 1);
    const at = (i: number): HTMLElement | undefined => rows[i]![Math.min(c, rows[i]!.length - 1)];
    // A disabled cell is passed in the direction of the move, up to the last row.
    for (let i = end; i >= 0 && i < rows.length && i !== r; i += direction) {
      const item = at(i);
      if (usable(item)) return item;
    }
    // Nothing usable ahead: a page move settles on the nearest usable row before its end.
    for (let i = end - direction; end !== r && i !== r && distance > 1; i -= direction) {
      const item = at(i);
      if (usable(item)) return item;
    }
    return undefined;
  }

  /** The number of rows that are fully visible in the nearest scroll area, at least 1. Without a scroll area: {@link PAGE_FALLBACK}. */
  #pageRows(rows: HTMLElement[][], from: HTMLElement): number {
    for (let node: Node | null = from; node; node = (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host ?? null) {
      if (!(node instanceof HTMLElement) || node === from) continue;
      const overflow = getComputedStyle(node).overflowY;
      if (node.scrollHeight > node.clientHeight && overflow !== 'visible' && overflow !== 'hidden') {
        const box = node.getBoundingClientRect();
        const fits = rows.filter((row) => {
          const rect = row[0]!.getBoundingClientRect();
          return rect.top >= box.top - LINE_TOLERANCE && rect.bottom <= box.bottom + LINE_TOLERANCE;
        });
        return Math.max(1, fits.length);
      }
    }
    return PAGE_FALLBACK;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    const item = this.itemFromEvent(event);
    if (!item || event.defaultPrevented || isComposing(event)) return;
    if (this.#options.onKeyDown?.(event, item) === true || event.defaultPrevented) return;
    if (event.altKey || event.metaKey) return;
    const move = gridMoveForKey(event, resolveDirection(this.#host));
    if (!move) return;
    event.preventDefault();
    this.move(move, item);
  };
}

/**
 * The move a key asks for in a grid, or undefined for a key that does not move. Left and Right are along the row (flipped in
 * RTL), Home and End go to the row ends and with Ctrl to the first and last item. Ctrl belongs to the page for every other key.
 * Shift, Alt and Meta are the caller's business. For an owner that moves focus itself (to extend a selection with Shift).
 */
export function gridMoveForKey(event: KeyboardEvent, direction: 'ltr' | 'rtl'): GridMove | undefined {
  let move: GridMove | undefined;
  switch (event.key) {
    case 'ArrowUp':
      move = 'up';
      break;
    case 'ArrowDown':
      move = 'down';
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
      // The key map flips the pair in RTL: the rows are in reading order, so the move is along the row.
      move = navigationAction(event, 'horizontal', direction) === 'next' ? 'next' : 'previous';
      break;
    case 'Home':
      move = event.ctrlKey ? 'first' : 'rowStart';
      break;
    case 'End':
      move = event.ctrlKey ? 'last' : 'rowEnd';
      break;
    case 'PageUp':
      move = 'pageUp';
      break;
    case 'PageDown':
      move = 'pageDown';
      break;
  }
  if (!move || (event.ctrlKey && event.key !== 'Home' && event.key !== 'End')) return undefined;
  return move;
}

/** True when two row lists hold the same items in the same rows. */
function sameRows(a: HTMLElement[][], b: HTMLElement[][]): boolean {
  return a.length === b.length && a.every((row, i) => row.length === b[i]!.length && row.every((item, j) => item === b[i]![j]));
}
