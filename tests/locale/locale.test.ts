// Unit tests for the localisation helpers (G19). No browser needed.
import { expect, test } from 'bun:test';
import { getCalendar, getFirstWeekday, getWeekdays } from '../../packages/core/src/locale/calendar';
import { detectTextDirection, getLocaleDirection, resolveDir } from '../../packages/core/src/locale/direction';
import {
  formatDate,
  formatList,
  formatNumber,
  getDateTimeFormat,
  getListFormat,
  getNumberFormat,
} from '../../packages/core/src/locale/format';

const date = Date.UTC(2024, 0, 15); // Monday 15 January 2024
const medium = { dateStyle: 'medium', timeZone: 'UTC' } as const;

test('formatDate in en-US, nl-NL and ar-EG (right to left)', () => {
  expect(formatDate(date, 'en-US', medium)).toBe('Jan 15, 2024');
  expect(formatDate(new Date(date), 'nl-NL', medium)).toBe('15 jan 2024');
  const arabic = formatDate(date, 'ar-EG', medium);
  expect(arabic).toContain('٢٠٢٤'); // Arabic-Indic digits
  expect(arabic).not.toMatch(/[0-9]/);
});

test('formatNumber in en-US, nl-NL and ar-EG (right to left)', () => {
  expect(formatNumber(1234567.891, 'en-US')).toBe('1,234,567.891');
  expect(formatNumber(1234567.891, 'nl-NL')).toBe('1.234.567,891');
  expect(formatNumber(1234.5, 'ar-EG')).toBe('١٬٢٣٤٫٥');
  expect(formatNumber(0.256, 'en-US', { style: 'percent' })).toBe('26%');
  expect(formatNumber(10n ** 12n, 'en-US')).toBe('1,000,000,000,000');
});

test('formatList follows the language of the locale', () => {
  const items = ['red', 'green', 'blue'];
  expect(formatList(items, 'en-US')).toBe('red, green, and blue');
  expect(formatList(items, 'en-US', { type: 'disjunction' })).toBe('red, green, or blue');
  expect(formatList(items, 'nl-NL')).toBe('red, green en blue');
  expect(formatList(items, 'ar-EG')).toContain('و');
  expect(formatList([], 'en-US')).toBe('');
});

test('formatters are cached by locale and options, in any option order', () => {
  expect(getNumberFormat('nl-NL')).toBe(getNumberFormat('nl-NL'));
  expect(getNumberFormat('nl-NL')).not.toBe(getNumberFormat('en-US'));
  expect(getNumberFormat('en-US', { style: 'percent' })).not.toBe(getNumberFormat('en-US'));
  expect(getDateTimeFormat('en-US', { dateStyle: 'short', timeZone: 'UTC' })).toBe(
    getDateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'short' }),
  );
  expect(getListFormat('en-US', { type: 'unit' })).toBe(getListFormat('en-US', { type: 'unit' }));
});

test('an invalid or empty locale does not throw', () => {
  expect(() => formatNumber(1, 'not a locale!')).not.toThrow();
  expect(() => formatNumber(1, '')).not.toThrow();
});

test('getCalendar', () => {
  expect(getCalendar('en-US')).toBe('gregory');
  expect(getCalendar('nl-NL')).toBe('gregory');
  expect(getCalendar('th-TH')).toBe('buddhist');
  expect(getCalendar('en-US-u-ca-japanese')).toBe('japanese');
});

test('getFirstWeekday: 1 is Monday, 7 is Sunday', () => {
  expect(getFirstWeekday('en-US')).toBe(7);
  expect(getFirstWeekday('nl-NL')).toBe(1);
  expect(getFirstWeekday('de-DE')).toBe(1);
  expect(getFirstWeekday('ar-EG')).toBe(6);
  expect(getFirstWeekday('en')).toBe(7); // region comes from the likely subtags
});

test('getWeekdays lists the names in the order of the week of the locale', () => {
  const us = getWeekdays('en-US');
  expect(us.map((d) => d.name)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
  expect(us.map((d) => d.day)).toEqual([7, 1, 2, 3, 4, 5, 6]);
  const nl = getWeekdays('nl-NL', 'short');
  expect(nl.map((d) => d.name)).toEqual(['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']);
  expect(getWeekdays('en-US', 'narrow')).toHaveLength(7);
  const eg = getWeekdays('ar-EG');
  expect(eg[0]!.day).toBe(6);
  // A caller cannot change the cached list.
  us[0]!.name = 'changed';
  expect(getWeekdays('en-US')[0]!.name).toBe('Sunday');
});

test('getLocaleDirection reads the language', () => {
  expect(getLocaleDirection('en-US')).toBe('ltr');
  expect(getLocaleDirection('nl-NL')).toBe('ltr');
  expect(getLocaleDirection('ar-EG')).toBe('rtl');
  expect(getLocaleDirection('he')).toBe('rtl');
  expect(getLocaleDirection('fa-IR')).toBe('rtl');
  expect(getLocaleDirection('ur')).toBe('rtl');
  expect(getLocaleDirection('ku-Arab')).toBe('rtl');
  expect(getLocaleDirection('ku-Latn')).toBe('ltr');
  expect(getLocaleDirection('zh-Hans')).toBe('ltr');
});

test('resolveDir: dir wins, then lang', () => {
  expect(resolveDir('rtl', 'en')).toBe('rtl');
  expect(resolveDir('ltr', 'ar-EG')).toBe('ltr');
  expect(resolveDir(' RTL ', 'en')).toBe('rtl');
  expect(resolveDir(null, 'ar-EG')).toBe('rtl');
  expect(resolveDir(undefined, 'nl-NL')).toBe('ltr');
  expect(resolveDir('bogus', 'he-IL')).toBe('rtl');
});

test('resolveDir with dir="auto" reads the first strong character', () => {
  expect(resolveDir('auto', 'en', 'مرحبا')).toBe('rtl');
  expect(resolveDir('auto', 'ar', 'Hello')).toBe('ltr');
  expect(resolveDir('auto', 'ar', '123 שלום')).toBe('rtl');
  expect(resolveDir('auto', 'he', '123 !')).toBe('rtl'); // no letter: locale decides
  expect(resolveDir('auto', 'en')).toBe('ltr');
  expect(detectTextDirection('  42 ')).toBeUndefined();
});
