import { getGraphemes } from './format';

/** One column of the numeric roll of `glass-text`: the character shown before and the one shown after. Equal when the column stays still. */
export interface RollColumn {
  readonly from: string;
  readonly to: string;
}

const DIGIT = /^\p{Nd}$/u;

/** The value 0 to 9 of a decimal digit of any script (`\p{Nd}`), or `undefined` for any other character. */
export function digitValue(character: string): number | undefined {
  if (!DIGIT.test(character)) return undefined;
  const code = character.codePointAt(0)!;
  // Every run of decimal digits in Unicode is made of blocks of ten that start at zero.
  let start = code;
  while (start > 0 && DIGIT.test(String.fromCodePoint(start - 1))) start -= 1;
  return (code - start) % 10;
}

let symbolCache: Map<string, { decimal: string; group: string }> | undefined;

/** The decimal and group separator of a locale, such as `,` and `.` for `de`. Empty strings when the locale is unknown. */
function localeSymbols(locale: string): { decimal: string; group: string } {
  symbolCache ??= new Map();
  let symbols = symbolCache.get(locale);
  if (!symbols) {
    symbols = { decimal: '', group: '' };
    try {
      for (const part of new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(11111.1)) {
        if (part.type === 'decimal') symbols.decimal = part.value;
        else if (part.type === 'group') symbols.group = part.value;
      }
    } catch {
      // An invalid locale tag: the guess below is used.
    }
    symbolCache.set(locale, symbols);
  }
  return symbols;
}

/**
 * Reads the number in a text, with digits of any script, a leading minus (`-` or U+2212) and one decimal separator.
 *
 * With a `locale` the separators are the ones of that locale ("1.234,5" is 1234.5 in `de`, "1,234.5" in `en`, and
 * "1.234" is 1234 in `de` but 1.234 in `en`). Without one (or when the locale has no separators) the text is guessed:
 * a last `.` or `,` followed by exactly three digits counts as a group separator, unless an earlier one of the other
 * kind is there or the number before it is 0 ("1,234" is 1234, "1,234.567" is 1234.567, "0.125" is 0.125).
 * Returns `NaN` when there is no digit.
 */
export function parseRollNumber(text: string, locale?: string): number {
  const symbols = locale ? localeSymbols(locale) : { decimal: '', group: '' };
  const known = symbols.decimal !== '';
  const isSeparator = (character: string): boolean =>
    known ? character === symbols.decimal : character === '.' || character === ',';
  let digits = '';
  let negative = false;
  const separators: { kind: string; at: number }[] = [];
  for (const character of text) {
    const value = digitValue(character);
    if (value !== undefined) digits += String(value);
    else if ((character === '-' || character === '−') && digits === '') negative = true;
    else if (isSeparator(character)) {
      separators.push({ kind: character, at: digits.length });
      digits += '.';
    }
  }
  if (!/\d/.test(digits)) return Number.NaN;
  const last = separators.at(-1);
  let decimalAt = -1;
  if (last) {
    if (known) decimalAt = last.at;
    else {
      const after = digits.length - last.at - 1;
      const otherKindBefore = separators.some((separator) => separator.kind !== last.kind);
      const zeroBefore = /^0*$/.test(digits.slice(0, last.at).replaceAll('.', ''));
      if (after !== 3 || otherKindBefore || zeroBefore) decimalAt = last.at;
    }
  }
  let plain = '';
  for (let index = 0; index < digits.length; index += 1) {
    const character = digits[index]!;
    if (character === '.' || character === ',') {
      if (index === decimalAt) plain += '.';
    } else plain += character;
  }
  const value = Number(plain);
  return negative ? -value : value;
}

/**
 * Lines two texts up at their end (numbers grow at the start) and returns one column per position, first to last.
 * A column is still when both texts have the same character there. The shorter text has an empty character in the
 * columns it lacks.
 */
export function alignRoll(from: string, to: string, locale: string): RollColumn[] {
  const before = getGraphemes(from, locale);
  const after = getGraphemes(to, locale);
  const length = Math.max(before.length, after.length);
  const columns: RollColumn[] = [];
  for (let offset = 0; offset < length; offset += 1) {
    columns.unshift({ from: before[before.length - 1 - offset] ?? '', to: after[after.length - 1 - offset] ?? '' });
  }
  return columns;
}

/** True when the roll moves up: the new number is larger than the old one. Texts without a number roll up. */
export function rollsUp(from: string, to: string, locale?: string): boolean {
  const before = parseRollNumber(from, locale);
  const after = parseRollNumber(to, locale);
  return !(Number.isFinite(before) && Number.isFinite(after) && after < before);
}
