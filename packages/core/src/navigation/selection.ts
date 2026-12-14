/**
 * Selection model: which items of a list, grid or table are selected (G18).
 *
 * ```ts
 * const selection = new SelectionModel<string>({ mode: 'multiple' });
 * selection.subscribe((selected) => render(selected));
 * selection.select('a');
 * selection.select('c', { extend: true });
 * selection.selectRange(['a', 'b', 'c', 'd'], 'd'); // from the anchor to 'd'
 * ```
 *
 * No DOM events are fired here: a component re-dispatches the native `change` event (D: P6).
 * Every changing method returns whether the selection changed. Nothing here runs at load (D: Q24).
 */

/** How many items may be selected: none, one, or any number. */
export type SelectionMode = 'none' | 'single' | 'multiple';

/** The selected keys of a collection. See the file comment. */
export class SelectionModel<K = string> {
  #mode: SelectionMode;
  #selected = new Set<K>();
  #anchor: K | undefined;
  readonly #listeners = new Set<(selected: ReadonlySet<K>) => void>();

  /**
   * @param options - `mode` defaults to `single`. `selected` is the first selection, trimmed to fit the mode.
   */
  constructor(options: { mode?: SelectionMode; selected?: Iterable<K> } = {}) {
    this.#mode = options.mode ?? 'single';
    if (options.selected) {
      for (const key of options.selected) this.#selected.add(key);
      this.#trim();
      this.#anchor = [...this.#selected].at(-1);
    }
  }

  /** The mode. Setting it trims the selection to fit: `single` keeps the last key, `none` clears. */
  get mode(): SelectionMode {
    return this.#mode;
  }

  set mode(mode: SelectionMode) {
    if (mode === this.#mode) return;
    this.#mode = mode;
    const before = this.#selected.size;
    this.#trim();
    if (mode === 'none') this.#anchor = undefined;
    if (this.#selected.size !== before) this.#notify();
  }

  /** The selected keys, in the order they were selected. Do not change it: use the methods. */
  get selected(): ReadonlySet<K> {
    return this.#selected;
  }

  /** The last key selected without `extend`. The start of a range select. */
  get anchor(): K | undefined {
    return this.#anchor;
  }

  /** Whether a key is selected. */
  isSelected(key: K): boolean {
    return this.#selected.has(key);
  }

  /**
   * Selects a key. `single` and `multiple` without `extend` replace the selection; `multiple` with `extend` adds.
   *
   * @returns Whether the selection changed.
   */
  select(key: K, options: { extend?: boolean } = {}): boolean {
    if (this.#mode === 'none') return false;
    const extend = options.extend === true && this.#mode === 'multiple';
    const next = extend ? new Set(this.#selected).add(key) : new Set([key]);
    if (!extend) this.#anchor = key;
    return this.#commit(next);
  }

  /**
   * Selects the keys between the anchor and `to`, in the order of `keys`. `multiple` only.
   * Without an anchor, or when the anchor or `to` is not in `keys`, it selects `to` alone.
   *
   * @returns Whether the selection changed.
   */
  selectRange(keys: readonly K[], to: K): boolean {
    if (this.#mode !== 'multiple') return false;
    const end = keys.indexOf(to);
    if (end < 0) return false;
    const start = this.#anchor === undefined ? -1 : keys.indexOf(this.#anchor);
    if (start < 0) {
      this.#anchor = to;
      return this.#commit(new Set([to]));
    }
    const [from, last] = start <= end ? [start, end] : [end, start];
    return this.#commit(new Set(keys.slice(from, last + 1)));
  }

  /** Removes a key from the selection. @returns Whether the selection changed. */
  deselect(key: K): boolean {
    if (!this.#selected.has(key)) return false;
    const next = new Set(this.#selected);
    next.delete(key);
    return this.#commit(next);
  }

  /** Selects a key that is not selected and deselects one that is. In `multiple` the others stay. @returns Whether the selection changed. */
  toggle(key: K): boolean {
    if (this.#selected.has(key)) return this.deselect(key);
    return this.select(key, { extend: true });
  }

  /** Replaces the selection, trimmed to fit the mode. @returns Whether the selection changed. */
  set(keys: Iterable<K>): boolean {
    if (this.#mode === 'none') return false;
    let next = new Set(keys);
    if (this.#mode === 'single' && next.size > 1) next = new Set([[...next].at(-1)!]);
    this.#anchor = [...next].at(-1);
    return this.#commit(next);
  }

  /** Deselects everything. @returns Whether the selection changed. */
  clear(): boolean {
    this.#anchor = undefined;
    return this.#commit(new Set());
  }

  /**
   * Calls the listener after every real change of the selection (not when a call changed nothing).
   *
   * @returns A function that removes the listener.
   */
  subscribe(listener: (selected: ReadonlySet<K>) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Keeps the last keys that the mode allows. */
  #trim(): void {
    if (this.#mode === 'none') this.#selected = new Set();
    else if (this.#mode === 'single' && this.#selected.size > 1) this.#selected = new Set([[...this.#selected].at(-1)!]);
  }

  #commit(next: Set<K>): boolean {
    const same = next.size === this.#selected.size && [...next].every((key) => this.#selected.has(key));
    if (same) return false;
    this.#selected = next;
    this.#notify();
    return true;
  }

  #notify(): void {
    for (const listener of [...this.#listeners]) listener(this.#selected);
  }
}
