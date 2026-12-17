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
