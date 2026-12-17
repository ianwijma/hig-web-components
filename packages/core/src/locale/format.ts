import { cached, normalizeLocale, optionsKey, type LazyCache } from './cache';

// One formatter per locale and options. Building an `Intl` formatter is slow, using one is fast.
const dateFormats: LazyCache<Intl.DateTimeFormat> = {};
const numberFormats: LazyCache<Intl.NumberFormat> = {};
const listFormats: LazyCache<Intl.ListFormat> = {};
const segmenters: LazyCache<Intl.Segmenter> = {};

/** The cache key, or `undefined` for options that cannot be keyed safely (then no cache is used). */
function keyOf(locale: string, options: object | undefined): string | undefined {
  const key = optionsKey(options);
  return key === undefined ? undefined : `${locale}|${key}`;
}

/**
 * Returns the cached `Intl.DateTimeFormat` for a locale and options.
 * An invalid locale falls back to the browser language.
 */
export function getDateTimeFormat(locale: string, options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const tag = normalizeLocale(locale);
  return cached(dateFormats, keyOf(tag, options), () => new Intl.DateTimeFormat(tag, options));
}

/**
 * Returns the cached `Intl.NumberFormat` for a locale and options.
 * An invalid locale falls back to the browser language.
 */
export function getNumberFormat(locale: string, options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const tag = normalizeLocale(locale);
  return cached(numberFormats, keyOf(tag, options), () => new Intl.NumberFormat(tag, options));
}

/**
 * Returns the cached `Intl.ListFormat` for a locale and options.
 * An invalid locale falls back to the browser language.
 */
export function getListFormat(locale: string, options?: Intl.ListFormatOptions): Intl.ListFormat {
  const tag = normalizeLocale(locale);
  return cached(listFormats, keyOf(tag, options), () => new Intl.ListFormat(tag, options));
}

/**
 * Splits text into user-perceived characters (grapheme clusters) for a locale, so an emoji,
 * a flag or a letter with combining marks stays one piece. Uses a cached `Intl.Segmenter`.
 * An invalid locale falls back to the browser language. Internal, not exported from the package entry.
 */
export function getGraphemes(text: string, locale: string): string[] {
  const tag = normalizeLocale(locale);
  const segmenter = cached(segmenters, tag, () => new Intl.Segmenter(tag, { granularity: 'grapheme' }));
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/**
 * Formats a date for a locale. The value is a `Date` or a timestamp in milliseconds.
 *
 * @example
 * formatDate(new Date(), 'nl-NL', { dateStyle: 'medium' });
 */
export function formatDate(value: Date | number, locale: string, options?: Intl.DateTimeFormatOptions): string {
  return getDateTimeFormat(locale, options).format(value);
}

/**
 * Formats a number for a locale, with digits, separators and grouping of that locale.
 *
 * @example
 * formatNumber(1234.5, 'de-DE', { style: 'currency', currency: 'EUR' });
 */
export function formatNumber(value: number | bigint, locale: string, options?: Intl.NumberFormatOptions): string {
  return getNumberFormat(locale, options).format(value);
}

/**
 * Formats a list of strings for a locale, for example `a, b, and c`.
 * Defaults to `type: 'conjunction'` and `style: 'long'`.
 *
 * @example
 * formatList(['red', 'green', 'blue'], 'en-US', { type: 'disjunction' });
 */
export function formatList(items: Iterable<string>, locale: string, options?: Intl.ListFormatOptions): string {
  return getListFormat(locale, options).format(items);
}
