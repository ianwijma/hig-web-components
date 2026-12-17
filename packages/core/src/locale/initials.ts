import { normalizeLocale } from './cache';
import { getGraphemes } from './format';

const MAX_OVERRIDE = 3;
/** A letter that can start a word: modifier letters (\p{Lm}, like the okina U+02BB) are not first letters. */
const HAS_LETTER = /(?!\p{Lm})\p{L}/u;
const WHITE_SPACE = /\s+/u;
/** A group in round, square or curly brackets (also the full-width ones) at the end, after white space. */
const TRAILING_NOTE = /\s+[(\[{（［｛][^)\]}）］｝]*[)\]}）］｝]$/u;

/**
 * The initials shown in an avatar (S03 section 4.1). Internal, not exported from the package entry.
 *
 * - `override` (the `initials` attribute): trimmed, at most 3 graphemes, used as is.
 * - Else words without a letter are skipped. Two or more words give the first grapheme of the
 *   first and of the last word, one word gives its first grapheme.
 * - A first word in a script without case (Han, Hangul, Thai, Arabic...) gives one grapheme.
 * - Letters are upper-cased for the locale (`ilker` in `tr` gives `İ`).
 *
 * Returns an empty string when there is nothing to show: the caller draws the person glyph.
 */
export function initialsFor(name: string, rawLocale: string, override?: string): string {
  const locale = normalizeLocale(rawLocale);
  const forced = override?.trim();
  if (forced) return getGraphemes(forced, locale).slice(0, MAX_OVERRIDE).join('');

  const words = withoutTrailingNote(name ?? '')
    .trim()
    .split(WHITE_SPACE)
    .filter((word) => HAS_LETTER.test(word));
  const first = words[0];
  if (first === undefined) return '';

  const firstLetter = firstLetterOf(first, locale);
  const upper = firstLetter.toLocaleUpperCase(locale);
  const hasCase = upper !== firstLetter.toLocaleLowerCase(locale);
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  if (!hasCase || last === undefined) return upper;

  return upper + firstLetterOf(last, locale).toLocaleUpperCase(locale);
}

/**
 * "Ian Wijma (Dr.)": a bracketed group at the very end is a title or a note, not a last name. It is only cut when
 * a word with a letter stays in front of it, so "(Ian)" alone still gives "I".
 */
function withoutTrailingNote(name: string): string {
  const rest = name.trim().replace(TRAILING_NOTE, '');
  return HAS_LETTER.test(rest) ? rest : name;
}

/** The first grapheme that holds a letter, so "(Ian)" gives "I". Words are already known to hold a letter. */
function firstLetterOf(word: string, locale: string): string {
  return getGraphemes(word, locale).find((grapheme) => HAS_LETTER.test(grapheme)) ?? '';
}
