// Pure helpers of the numeric roll of glass-text (no browser).
import { expect, test } from 'bun:test';
import { alignRoll, digitValue, parseRollNumber, rollsUp } from '../../packages/core/src/locale/numeric-roll';

test('digitValue reads decimal digits of any script', () => {
  expect(digitValue('7')).toBe(7);
  expect(digitValue('٣')).toBe(3);
  expect(digitValue('९')).toBe(9);
  expect(digitValue('𝟜')).toBe(4);
  expect(digitValue('a')).toBeUndefined();
  expect(digitValue('.')).toBeUndefined();
});

test('parseRollNumber handles signs, separators and scripts', () => {
  expect(parseRollNumber('42')).toBe(42);
  expect(parseRollNumber('-5')).toBe(-5);
  expect(parseRollNumber('−5')).toBe(-5);
  expect(parseRollNumber('1,234')).toBe(1234);
  expect(parseRollNumber('1,234.567')).toBe(1234.567);
  expect(parseRollNumber('1.234,5')).toBe(1234.5);
  expect(parseRollNumber('1.234.567')).toBe(1234567);
  expect(parseRollNumber('3.5')).toBe(3.5);
  expect(parseRollNumber('٢٠')).toBe(20);
  expect(parseRollNumber('$12')).toBe(12);
  expect(parseRollNumber('none')).toBeNaN();
});

test('alignRoll lines texts up at their end', () => {
  expect(alignRoll('99', '100', 'en')).toEqual([
    { from: '', to: '1' },
    { from: '9', to: '0' },
    { from: '9', to: '0' },
  ]);
  expect(alignRoll('129', '130', 'en').map((column) => column.from === column.to)).toEqual([true, false, false]);
});

test('rollsUp is false only when both numbers parse and the new one is smaller', () => {
  expect(rollsUp('1', '2')).toBe(true);
  expect(rollsUp('2', '1')).toBe(false);
  expect(rollsUp('2', '2')).toBe(true);
  expect(rollsUp('abc', 'abd')).toBe(true);
  expect(rollsUp('1,000', '999')).toBe(false);
});

test('decimals compare as real numbers: 0.125 to 0.5 rolls up', () => {
  expect(parseRollNumber('0.125')).toBe(0.125);
  expect(parseRollNumber('0,125')).toBe(0.125);
  expect(rollsUp('0.125', '0.5')).toBe(true);
  expect(rollsUp('0.5', '0.125')).toBe(false);
  expect(rollsUp('0,125', '0,5', 'nl')).toBe(true);
});

test('separators follow the locale when one is given', () => {
  expect(parseRollNumber('1.234,5', 'de')).toBe(1234.5);
  expect(parseRollNumber('1,234.5', 'en')).toBe(1234.5);
  expect(parseRollNumber('1.234', 'de')).toBe(1234);
  expect(parseRollNumber('1.234', 'en')).toBe(1.234);
  expect(parseRollNumber('1,234', 'de')).toBe(1.234);
  expect(parseRollNumber('1,234', 'en')).toBe(1234);
  expect(parseRollNumber('1 234,5', 'fr')).toBe(1234.5);
  expect(parseRollNumber('١٬٢٣٤٫٥', 'ar-EG')).toBe(1234.5);
  // 1.5 is bigger than 1.234 in English; in German 1.234 is 1234 and so the roll goes down.
  expect(rollsUp('1.234', '1.5', 'en')).toBe(true);
  expect(rollsUp('1.234', '1,5', 'de')).toBe(false);
  expect(rollsUp('1,234.5', '1,234.25', 'en')).toBe(false);
  expect(rollsUp('1.234,5', '1.234,25', 'de')).toBe(false);
});

test('a text that does not fit the locale format is read as a plain number', () => {
  // Plain JS numbers in a German page: "1.5" has a group of one digit, so it is 1.5, not 15.
  expect(parseRollNumber('1.5', 'de')).toBe(1.5);
  expect(parseRollNumber('1.25', 'de')).toBe(1.25);
  expect(parseRollNumber('1.2345', 'de')).toBe(1.2345);
  expect(parseRollNumber('0.125', 'de')).toBe(0.125);
  expect(parseRollNumber('1234.5', 'de')).toBe(1234.5);
  expect(rollsUp('1.5', '1.25', 'de')).toBe(false);
  expect(rollsUp('1.25', '1.5', 'de')).toBe(true);
  // Text in the locale format keeps the locale reading.
  expect(parseRollNumber('1.234', 'de')).toBe(1234);
  expect(parseRollNumber('12.345.678,9', 'de')).toBe(12345678.9);
  expect(parseRollNumber('1,5', 'de')).toBe(1.5);
  // English and French.
  expect(parseRollNumber('1,5', 'en')).toBe(1.5);
  expect(parseRollNumber('1,234', 'en')).toBe(1234);
  expect(parseRollNumber('12,34', 'en')).toBe(12.34);
  expect(parseRollNumber('1 234,5', 'fr')).toBe(1234.5);
  expect(parseRollNumber('1 234,5', 'fr')).toBe(1234.5);
  expect(parseRollNumber('1.5', 'fr')).toBe(1.5);
  expect(parseRollNumber('1,5', 'fr')).toBe(1.5);
});
