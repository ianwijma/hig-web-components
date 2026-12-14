import { normalizeLocale } from './cache';

/** Text direction. */
export type GlassDirection = 'ltr' | 'rtl';

type LocaleWithTextInfo = Intl.Locale & {
  getTextInfo?: () => { direction?: string };
  textInfo?: { direction?: string };
};

// Scripts that are written right to left: ISO 15924 code and Unicode script name. One list serves
// the locale fallback (code) and the first-strong-character detection (name).
const RTL_SCRIPTS: ReadonlyArray<readonly [code: string, name: string]> = [
  ['Arab', 'Arabic'],
  ['Hebr', 'Hebrew'],
  ['Syrc', 'Syriac'],
  ['Thaa', 'Thaana'],
  ['Nkoo', 'Nko'],
  ['Adlm', 'Adlam'],
  ['Rohg', 'Hanifi_Rohingya'],
  ['Mand', 'Mandaic'],
  ['Samr', 'Samaritan'],
  ['Mend', 'Mende_Kikakui'],
  ['Phnx', 'Phoenician'],
  ['Armi', 'Imperial_Aramaic'],
];

// Built on first use (a `new RegExp` at load time would run code on import).
const detectors: { strong?: RegExp; rtl?: RegExp } = {};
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
  if (script) return RTL_SCRIPTS.some(([code]) => code === script) ? 'rtl' : 'ltr';
  if (info?.direction === 'ltr') return 'ltr';
  return RTL_LANGUAGES.includes(intlLocale.language) ? 'rtl' : 'ltr';
}

/**
 * Finds the direction of a text from its first strong character, as `dir="auto"` does.
 * Only letters and the marks LRM, RLM and ALM are strong. Digits and combining marks are not.
 * Returns `undefined` when the text has no strong character, so the caller picks the fallback.
 */
export function detectTextDirection(text: string): GlassDirection | undefined {
  const strong = (detectors.strong ??= /[‎‏؜]|\p{L}/u);
  const rtl = (detectors.rtl ??= new RegExp(`^(?:[\\u200F\\u061C]|${RTL_SCRIPTS.map(([, name]) => `\\p{Script=${name}}`).join('|')})$`, 'u'));
  const char = strong.exec(text)?.[0];
  if (!char) return undefined;
  return rtl.test(char) ? 'rtl' : 'ltr';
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
