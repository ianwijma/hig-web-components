/**
 * Typeahead: finds the item whose label starts with what the user typed (G12b).
 *
 * Pure: no listeners and no timers. The caller passes the key and its `timeStamp`. A pause longer than the
 * timeout starts a new search. Nothing here runs at load (D: Q24).
 */

/** How long a pause ends a search. A native select waits about one second. */
export const TYPEAHEAD_TIMEOUT_MS = 1000;

/** Options of {@link Typeahead}. */
export interface TypeaheadOptions {
  /** Pause in milliseconds that starts a new search. */
  timeout?: number;
}

function labelOf(item: HTMLElement): string {
  return (item.getAttribute('aria-label') ?? item.textContent ?? '').trim().toLocaleLowerCase();
}

/** Typed-text search over a list of items. */
export class Typeahead {
  readonly #timeout: number;
  #buffer = '';
  #last = Number.NEGATIVE_INFINITY;

  constructor(options: TypeaheadOptions = {}) {
    this.#timeout = options.timeout ?? TYPEAHEAD_TIMEOUT_MS;
  }

  /** True while a search is running: the buffer has text and the pause was short. */
  get active(): boolean {
    return this.#buffer !== '' && performance.now() - this.#last <= this.#timeout;
  }

  /** Clears the search. */
  reset(): void {
    this.#buffer = '';
  }

  /**
   * Adds a key to the search and returns the matching item, or null.
   * The search starts after `current` and wraps. Typing one character again and again cycles through the
   * items that start with it. Disabled items are skipped.
   */
  match(
    key: string,
    timeStamp: number,
    items: HTMLElement[],
    current: HTMLElement | null,
    isDisabled: (item: HTMLElement) => boolean,
  ): HTMLElement | null {
    if (timeStamp - this.#last > this.#timeout) this.#buffer = '';
    this.#last = timeStamp;
    this.#buffer += key.toLocaleLowerCase();

    const chars = [...this.#buffer];
    const repeated = chars.length > 1 && chars.every((c) => c === chars[0]);
    const needle = repeated ? chars[0]! : this.#buffer;
    const start = current ? items.indexOf(current) : -1;
    // A repeated character moves on from the current item. A longer prefix may keep the current one.
    const first = repeated || chars.length === 1 ? start + 1 : Math.max(start, 0);
    for (let i = 0; i < items.length; i++) {
      const item = items[(first + i) % items.length]!;
      if (isDisabled(item)) continue;
      if (labelOf(item).startsWith(needle)) return item;
    }
    return null;
  }
}
