// Shared cache and locale clean-up for the localisation helpers (G19). Internal, not exported from the package entry.

/** Most entries a cache holds. When it is full the cache is emptied, so a long-lived page cannot grow without bound. */
const MAX_ENTRIES = 256;

/** A lazily created cache. The `Map` is made on first use, so importing a module makes nothing (D: Q24). */
export interface LazyCache<T> {
  map?: Map<string, T>;
}

/** Returns the cached value for a key, or makes it once. An `undefined` key means do not cache: make a fresh value. */
export function cached<T>(store: LazyCache<T>, key: string | undefined, make: () => T): T {
  if (key === undefined) return make();
  const map = (store.map ??= new Map());
  let value = map.get(key);
  if (value === undefined) {
    if (map.size >= MAX_ENTRIES) map.clear();
    value = make();
    map.set(key, value);
  }
  return value;
}

/**
 * A stable key for an options object: the same options in any property order give the same key.
 * Returns `undefined` when the object has a prototype other than `Object.prototype` or `null`:
 * `Intl` also reads inherited options, which a key of own properties would miss, so such options are not cached.
 */
export function optionsKey(options: object | undefined): string | undefined {
  if (!options) return '';
  const proto = Object.getPrototypeOf(options);
  if (proto !== Object.prototype && proto !== null) return undefined;
  const entries = Object.entries(options)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(entries);
}

/**
 * Turns a BCP 47 tag into its canonical form. An empty or invalid tag falls back to the
 * browser language, and to `en` where there is no browser, so `Intl` never throws.
 */
export function normalizeLocale(locale: string | undefined | null): string {
  for (const candidate of [locale, typeof navigator === 'undefined' ? undefined : navigator.language]) {
    if (!candidate) continue;
    try {
      const [canonical] = Intl.getCanonicalLocales(candidate);
      if (canonical) return canonical;
    } catch {
      // Invalid tag: try the next candidate.
    }
  }
  return 'en';
}
