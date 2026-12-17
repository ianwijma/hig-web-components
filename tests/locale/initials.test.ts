// Unit tests for the avatar initials logic (S03 section 4.1, test A1). No browser needed.
import { expect, test } from 'bun:test';
import { getGraphemes } from '../../packages/core/src/locale/format';
import { initialsFor } from '../../packages/core/src/locale/initials';

test('two words: first and last', () => {
  expect(initialsFor('Ian Wijma', 'en')).toBe('IW');
  expect(initialsFor('  anna   smith ', 'en')).toBe('AS');
});

test('three words: first and last word', () => {
  expect(initialsFor('Ian van Wijma', 'nl')).toBe('IW');
});

test('one word: first letter', () => {
  expect(initialsFor('Anna', 'en')).toBe('A');
  expect(initialsFor('anna', 'en')).toBe('A');
});

test('script without case gives one grapheme', () => {
  expect(initialsFor('李小龙', 'zh')).toBe('李');
  expect(initialsFor('김민수', 'ko')).toBe('김');
  expect(initialsFor('李 小龙', 'zh')).toBe('李');
  expect(initialsFor('محمد علي', 'ar')).toBe('م');
});

test('Turkish upper-casing uses the locale', () => {
  expect(initialsFor('ilker', 'tr')).toBe('İ');
  expect(initialsFor('ilker', 'en')).toBe('I');
});

test('emoji words are skipped, emoji are not letters', () => {
  expect(initialsFor('😀 Anna', 'en')).toBe('A');
  expect(initialsFor('Anna 🎉', 'en')).toBe('A');
  expect(initialsFor('😀🎉', 'en')).toBe('');
});

test('combining marks stay with their letter', () => {
  const decomposed = 'émile';
  expect(initialsFor(decomposed, 'fr')).toBe('É');
  expect(initialsFor('émile', 'fr')).toBe('É');
});

test('words without a letter are skipped', () => {
  expect(initialsFor('(Ian) Wijma', 'en')).toBe('IW');
  expect(initialsFor('Ian 😀', 'en')).toBe('I');
  expect(initialsFor('Ian - Wijma', 'en')).toBe('IW');
  expect(initialsFor('Ian 42', 'en')).toBe('I');
  expect(initialsFor('--- ...', 'en')).toBe('');
  expect(initialsFor('123', 'en')).toBe('');
});

test('a bracketed group at the end is a title or note, not the last name', () => {
  expect(initialsFor('Ian Wijma (Dr.)', 'en')).toBe('IW');
  expect(initialsFor('Ian Wijma (Dr. h.c.)', 'en')).toBe('IW');
  expect(initialsFor('Ian Wijma [admin]', 'en')).toBe('IW');
  // Only a trailing group: a leading one is kept, and a name that is only a group still gives a letter.
  expect(initialsFor('(Ian) Wijma', 'en')).toBe('IW');
  expect(initialsFor('(Ian)', 'en')).toBe('I');
});

test('a leading modifier letter (okina) is not the first letter', () => {
  expect(initialsFor('ʻIolani Kamaka', 'en')).toBe('IK');
  expect(initialsFor('ʻIolani', 'en')).toBe('I');
});

test('override is used as is, trimmed, at most 3 graphemes', () => {
  expect(initialsFor('Ian Wijma', 'en', ' xy ')).toBe('xy');
  expect(initialsFor('Ian Wijma', 'en', 'abcd')).toBe('abc');
  expect(initialsFor('', 'en', '😀🎉👍👌')).toBe('😀🎉👍');
  expect(initialsFor('Ian Wijma', 'en', '   ')).toBe('IW');
});

test('empty name gives no initials (person glyph)', () => {
  expect(initialsFor('', 'en')).toBe('');
  expect(initialsFor('   ', 'en')).toBe('');
});

test('an invalid locale does not throw', () => {
  expect(initialsFor('Ian Wijma', 'not a locale')).toBe('IW');
});

test('getGraphemes keeps clusters together', () => {
  expect(getGraphemes('éa', 'en')).toEqual(['é', 'a']);
  expect(getGraphemes('👨‍👩‍👧x', 'en')).toEqual(['👨‍👩‍👧', 'x']);
  expect(getGraphemes('', 'en')).toEqual([]);
});
