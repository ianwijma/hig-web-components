import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveSetting } from '../config/resolve';
import { type GlassSettings, SETTINGS } from '../config/settings';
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
  // While anything subscribes, the shared lists answer: no `matchMedia` call per read.
  const shared = hub?.lists.get(query);
  if (shared) return shared.matches;
  return globalThis.matchMedia?.(query)?.matches ?? false;
}

/**
 * Reads `transparency` or `contrast`: a valid attribute on the document root (`<html transparency="reduced">`,
 * `<html contrast="more">`) wins over `configure()`, which wins over the default `auto` (D: Q7).
 * An invalid attribute value is ignored. These two settings are global only.
 */
function resolveRootSetting<K extends 'transparency' | 'contrast'>(element: Element, name: K): GlassSettings[K] {
  const { attribute, parse } = SETTINGS[name];
  const raw = globalThis.document?.documentElement.getAttribute(attribute);
  const fromAttribute = raw === null || raw === undefined ? undefined : parse(raw);
  // Like the page-element attributes of `platform` and `control-size`: any valid value wins, `auto` too
  // (it then follows the media query, not `configure()`).
  return (fromAttribute ?? resolveSetting(element, name)) as GlassSettings[K];
}

/**
 * Reads the four preference modes for an element. The `motion` setting resolves as usual (component, area,
 * global, default; D: P1). `transparency` and `contrast` are global only: the root attribute
 * `<html transparency="reduced">` or `<html contrast="more">` wins over `configure()`, then the default `auto`.
 * `auto` from any source falls back to the media query (D: Q7).
 * Nothing is cached, so call it again after a change (or use `observePreferences`).
 */
export function getPreferences(element: Element): GlassPreferences {
  const motion = resolveSetting(element, 'motion');
  const transparency = resolveRootSetting(element, 'transparency');
  const contrast = resolveRootSetting(element, 'contrast');
  return {
    motion: motion === 'auto' ? (matches(REDUCED_MOTION_QUERY) ? 'reduced' : 'full') : motion,
    // D: Q7. Safari lacks the query, so `auto` there is false.
    reducedTransparency: transparency === 'auto' ? matches(REDUCED_TRANSPARENCY_QUERY) : transparency === 'reduced',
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

/**
 * Runs `check` on every media query change, config change and change of the root `transparency` or `contrast`
 * attribute. Returns a function that removes the listeners. Created per subscription, never at import.
 */
function listen(check: () => void): () => void {
  const shared = (hub ??= startHub());
  shared.subscribers.add(check);
  return () => {
    shared.subscribers.delete(check);
    if (shared.subscribers.size === 0 && hub === shared) {
      shared.stop();
      hub = undefined;
    }
  };
}

/** The one set of listeners shared by all subscribers. */
interface Hub {
  /** The checks of every current subscriber (controllers and observers). */
  readonly subscribers: Set<() => void>;
  /** The media query lists, kept so reading a preference needs no `matchMedia` call. */
  readonly lists: Map<string, MediaQueryList>;
  stop(): void;
}

/** Created on the first subscription, released on the last. Nothing exists at import. */
let hub: Hub | undefined;

function startHub(): Hub {
  const lists = new Map<string, MediaQueryList>();
  const subscribers = new Set<() => void>();
  const run = (): void => {
    for (const check of [...subscribers]) check();
  };
  for (const query of QUERIES) {
    const list = globalThis.matchMedia?.(query);
    if (!list) continue;
    list.addEventListener('change', run);
    lists.set(query, list);
  }
  const stopConfig = onConfigChange(run);
  let attributes: MutationObserver | undefined;
  if (typeof MutationObserver !== 'undefined' && globalThis.document) {
    attributes = new MutationObserver(run);
    attributes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [SETTINGS.transparency.attribute, SETTINGS.contrast.attribute],
    });
  }
  return {
    subscribers,
    lists,
    stop() {
      for (const list of lists.values()) list.removeEventListener('change', run);
      stopConfig();
      attributes?.disconnect();
    },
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
