import { normalizeLocale } from './cache';

/** Text direction. */
export type GlassDirection = 'ltr' | 'rtl';

type LocaleWithTextInfo = Intl.Locale & {
  getTextInfo?: () => { direction?: string };
  textInfo?: { direction?: string };
};

// Fallback for a browser without `Intl.Locale` text info. Scripts that are written right to left (ISO 15924).
const RTL_SCRIPTS = ['Arab', 'Hebr', 'Syrc', 'Thaa', 'Nkoo', 'Adlm', 'Rohg', 'Mand', 'Samr', 'Mend', 'Phnx', 'Armi'];
// Used only when the script of a tag cannot be worked out. ISO 639 language codes.
const RTL_LANGUAGES = ['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi'];

/**
 * Returns the writing direction of a locale. Uses `Intl.Locale` text info, with a fallback
 * on the script of the locale (a list of right-to-left scripts, then of languages).
 *
 * @example
 * getLocaleDirection('ar-EG'); // 'rtl'
 * getLocaleDirection('nl-NL'); // 'ltr'
 */
export function getLocaleDirection(locale: string): GlassDirection {
  const intlLocale = new Intl.Locale(normalizeLocale(locale)) as LocaleWithTextInfo;
  const info = typeof intlLocale.getTextInfo === 'function' ? intlLocale.getTextInfo() : intlLocale.textInfo;
  if (info?.direction === 'rtl') return 'rtl';
  // Some engines work out text info from the language alone (so `ku-Arab` reads `ltr`), so the script is checked too.
  const script = intlLocale.script ?? intlLocale.maximize().script;
  if (script) return RTL_SCRIPTS.includes(script) ? 'rtl' : 'ltr';
  if (info?.direction === 'ltr') return 'ltr';
  return RTL_LANGUAGES.includes(intlLocale.language) ? 'rtl' : 'ltr';
}

/**
 * Finds the direction of a text from its first strong character, as `dir="auto"` does.
 * Returns `undefined` when the text has no letter, so the caller picks the fallback.
 */
export function detectTextDirection(text: string): GlassDirection | undefined {
  // Letters of a right-to-left script are strong right to left. Any other letter is strong left to right.
  const match = /(\p{Script=Arabic}|\p{Script=Hebrew}|\p{Script=Syriac}|\p{Script=Thaana}|\p{Script=Nko}|\p{Script=Adlam})|\p{L}/u.exec(text);
  if (!match) return undefined;
  return match[1] ? 'rtl' : 'ltr';
}

/**
 * Turns a `dir` value into a direction. `ltr` and `rtl` are used as they are. `auto` reads the
 * first strong character of the text when given, else falls back on the locale. No `dir`
 * (or an invalid one) means the direction comes from the locale.
 *
 * @param dir The value of a `dir` attribute.
 * @param locale The language, used when `dir` does not decide.
 * @param text The text that `dir="auto"` reads.
 *
 * @example
 * resolveDir('rtl', 'en'); // 'rtl'
 * resolveDir(null, 'he-IL'); // 'rtl'
 * resolveDir('auto', 'en', 'مرحبا'); // 'rtl'
 */
export function resolveDir(dir: string | null | undefined, locale: string, text?: string): GlassDirection {
  const value = dir?.trim().toLowerCase();
  if (value === 'ltr' || value === 'rtl') return value;
  if (value === 'auto' && text) {
    const detected = detectTextDirection(text);
    if (detected) return detected;
  }
  return getLocaleDirection(locale);
}
