/**
 * Restore registry: components register small hooks that save and restore their state (G18).
 * It is the analogue of UIKit state restoration: scroll position, a text field, an open section.
 *
 * ```ts
 * const registry = new RestoreRegistry();
 * registry.register('list', { save: () => ({ top: list.scrollTop }), restore: (s) => (list.scrollTop = s.top) });
 * const snapshot = registry.save(); // structured-cloneable, safe for history.state
 * registry.restore(snapshot);
 * ```
 *
 * There is no global registry: the app owns one and hands it to `NavigationStack` (option `restore`).
 * Nothing here runs at load (D: Q24).
 */

/** A pair of functions that save and restore the state of one thing. */
export interface RestoreHook<S = unknown> {
  /** Returns the state. It must be structured-cloneable (plain objects, arrays, strings, numbers). */
  save(): S;
  /** Puts a state from `save` back. */
  restore(state: S): void;
}

/** What `RestoreRegistry.save` returns: the saved state of every hook, by key. */
export type RestoreSnapshot = Record<string, unknown>;

/** A set of restore hooks, each under its own key. See the file comment. */
export class RestoreRegistry {
  readonly #hooks = new Map<string, RestoreHook<any>>();

  /** How many hooks are registered. */
  get size(): number {
    return this.#hooks.size;
  }

  /**
   * Registers a hook. A second hook under the same key replaces the first.
   *
   * @param key - Unique name of the state, for example `list-scroll`.
   * @param hook - The save and restore functions.
   * @returns A function that removes the hook again (only if it is still the one registered).
   */
  register<S>(key: string, hook: RestoreHook<S>): () => void {
    this.#hooks.set(key, hook);
    return () => {
      if (this.#hooks.get(key) === hook) this.#hooks.delete(key);
    };
  }

  /** Calls `save` on every hook and collects the results by key. */
  save(): RestoreSnapshot {
    const snapshot: RestoreSnapshot = {};
    for (const [key, hook] of this.#hooks) snapshot[key] = hook.save();
    return snapshot;
  }

  /**
   * Calls `restore` for every hook whose key is in the snapshot. Unknown keys are ignored.
   * A hook that throws does not stop the others: after the loop the first error is rethrown.
   *
   * @param snapshot - A snapshot from `save`. `undefined` and `null` do nothing.
   */
  restore(snapshot: RestoreSnapshot | undefined | null): void {
    if (!snapshot) return;
    let failed = false;
    let firstError: unknown;
    for (const [key, hook] of [...this.#hooks]) {
      if (!Object.prototype.hasOwnProperty.call(snapshot, key)) continue;
      try {
        hook.restore(snapshot[key]);
      } catch (error) {
        if (!failed) {
          failed = true;
          firstError = error;
        }
      }
    }
    if (failed) throw firstError;
  }
}
