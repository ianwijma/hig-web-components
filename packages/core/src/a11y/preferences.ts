import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveSetting } from '../config/resolve';
import { onConfigChange } from '../config/store';

/** Media query for the reduced motion preference. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/** Media query for the reduced transparency preference. */
export const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';
/** Media query for the more contrast preference. */
export const MORE_CONTRAST_QUERY = '(prefers-contrast: more)';
/** Media query for forced colours (high contrast mode). */
export const FORCED_COLORS_QUERY = '(forced-colors: active)';

/** The user preference modes after the settings are applied. */
export interface GlassPreferences {
  /** Motion level. `reduced` and `none` come from the setting or from `prefers-reduced-motion` (D: Q12). */
  motion: 'full' | 'reduced' | 'none';
  /** Reduced transparency is on (setting `reduced`, or `auto` and the media query). */
  reducedTransparency: boolean;
  /** More contrast is on (setting `more`, or `auto` and the media query). */
  moreContrast: boolean;
  /** Forced colours are active. Media query only, there is no setting. */
  forcedColors: boolean;
}

const QUERIES = [REDUCED_MOTION_QUERY, REDUCED_TRANSPARENCY_QUERY, MORE_CONTRAST_QUERY, FORCED_COLORS_QUERY] as const;

/** Whether a media query matches. False when `matchMedia` does not exist. */
function matches(query: string): boolean {
  return globalThis.matchMedia?.(query)?.matches ?? false;
}

/**
 * Reads the four preference modes for an element. The `motion`, `transparency` and `contrast` settings
 * resolve as usual (component, area, global, default; D: P1) and `auto` falls back to the media query.
 * Nothing is cached, so call it again after a change (or use `observePreferences`).
 */
export function getPreferences(element: Element): GlassPreferences {
  const motion = resolveSetting(element, 'motion');
  const transparency = resolveSetting(element, 'transparency');
  const contrast = resolveSetting(element, 'contrast');
  return {
    motion: motion === 'auto' ? (matches(REDUCED_MOTION_QUERY) ? 'reduced' : 'full') : motion,
    // UNCONFIRMED (Q7): placeholder values from settings.ts. Safari lacks the query, so `auto` there is false.
    reducedTransparency: transparency === 'auto' ? matches(REDUCED_TRANSPARENCY_QUERY) : transparency === 'reduced',
    // UNCONFIRMED (Q7): placeholder values from settings.ts.
    moreContrast: contrast === 'auto' ? matches(MORE_CONTRAST_QUERY) : contrast === 'more',
    forcedColors: matches(FORCED_COLORS_QUERY),
  };
}

function same(a: GlassPreferences, b: GlassPreferences): boolean {
  return (
    a.motion === b.motion &&
    a.reducedTransparency === b.reducedTransparency &&
    a.moreContrast === b.moreContrast &&
    a.forcedColors === b.forcedColors
  );
}

/**
 * Calls back when a preference of an element changes: a media query changes or the config changes.
 * The callback only runs when a field of the result differs. It does not run for the current value.
 * Returns a function that removes every listener.
 */
export function observePreferences(element: Element, callback: (prefs: GlassPreferences) => void): () => void {
  let current = getPreferences(element);
  return listen(() => {
    const next = getPreferences(element);
    if (same(current, next)) return;
    current = next;
    callback(next);
  });
}

/** Runs `check` on every media query change and config change. Returns a function that removes the listeners. */
function listen(check: () => void): () => void {
  const lists = QUERIES.map((query) => globalThis.matchMedia?.(query)).filter((list): list is MediaQueryList => !!list);
  for (const list of lists) list.addEventListener('change', check);
  const stopConfig = onConfigChange(check);
  return () => {
    for (const list of lists) list.removeEventListener('change', check);
    stopConfig();
  };
}

/**
 * Lit controller that keeps the preferences of its host current and requests an update on change.
 *
 * ```ts
 * #preferences = new GlassPreferencesController(this);
 * // in render(): this.#preferences.value.reducedTransparency
 * ```
 */
export class GlassPreferencesController implements ReactiveController {
  #host: ReactiveControllerHost & Element;
  #value: GlassPreferences | undefined;
  #stop: (() => void) | undefined;

  constructor(host: ReactiveControllerHost & Element) {
    this.#host = host;
    host.addController(this);
  }

  /** The current preferences. Read from the host when it is not connected. */
  get value(): GlassPreferences {
    return this.#value ?? getPreferences(this.#host);
  }

  /** Lit controller hook: starts watching the preferences when the host connects. */
  hostConnected(): void {
    this.#stop?.();
    this.#value = getPreferences(this.#host);
    // One last-seen value: the same field that `hostUpdate` refreshes.
    this.#stop = listen(() => {
      const next = getPreferences(this.#host);
      if (this.#value && same(this.#value, next)) return;
      this.#value = next;
      this.#host.requestUpdate();
    });
  }

  /** Reads the preferences again before each render, so a change of the host's own `motion` attribute is seen. */
  hostUpdate(): void {
    this.#value = getPreferences(this.#host);
  }

  /** Lit controller hook: stops watching the preferences when the host disconnects. */
  hostDisconnected(): void {
    this.#stop?.();
    this.#stop = undefined;
    this.#value = undefined;
  }
}
