// Key parser of glass-kbd (S03 part K): tokens, order, glyphs, names. No browser.
import { expect, test } from 'bun:test';
import { matchesKeys, parseKeys, spokenKeys } from '../../packages/core/src/interaction/keys';

/** A `keydown`, as far as {@link matchesKeys} reads it. */
const press = (key: string, code: string, held: Partial<Record<'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey', boolean>> = {}): KeyboardEvent =>
  ({ key, code, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...held }) as KeyboardEvent;

test('matchesKeys: exactly the modifiers and the key', () => {
  expect(matchesKeys(press('k', 'KeyK', { ctrlKey: true }), 'ctrl+k')).toBe(true);
  // Caps Lock types a capital.
  expect(matchesKeys(press('K', 'KeyK', { ctrlKey: true }), 'ctrl+k')).toBe(true);
  expect(matchesKeys(press('K', 'KeyK', { ctrlKey: true, shiftKey: true }), 'ctrl+k')).toBe(false);
  expect(matchesKeys(press('K', 'KeyK', { ctrlKey: true, shiftKey: true }), 'ctrl+shift+k')).toBe(true);
  expect(matchesKeys(press('k', 'KeyK'), 'ctrl+k')).toBe(false);
  expect(matchesKeys(press('k', 'KeyK', { metaKey: true }), 'cmd+k')).toBe(true);
  expect(matchesKeys(press('j', 'KeyJ', { ctrlKey: true }), 'ctrl+k')).toBe(false);
  expect(matchesKeys(press('Control', 'ControlLeft', { ctrlKey: true }), 'ctrl')).toBe(false);
  expect(matchesKeys(press('k', 'KeyK'), '')).toBe(false);
});

test('matchesKeys: a keydown without a key (autofill) matches nothing and does not throw', () => {
  expect(matchesKeys({ type: 'keydown' } as KeyboardEvent, 'ctrl+k')).toBe(false);
  expect(matchesKeys({ type: 'keydown' } as KeyboardEvent, '')).toBe(false);
});

test('matchesKeys: other layouts, Option, Shift with a digit, and named keys', () => {
  expect(matchesKeys(press('л', 'KeyK', { ctrlKey: true }), 'ctrl+k')).toBe(true);
  expect(matchesKeys(press('˚', 'KeyK', { altKey: true }), 'alt+k')).toBe(true);
  // Dvorak: the key at the place of K types T, so it is not K.
  expect(matchesKeys(press('t', 'KeyK', { ctrlKey: true }), 'ctrl+k')).toBe(false);
  expect(matchesKeys(press('!', 'Digit1', { ctrlKey: true, shiftKey: true }), 'ctrl+shift+1')).toBe(true);
  expect(matchesKeys(press('!', 'Digit1', { ctrlKey: true, shiftKey: true }), 'ctrl+1')).toBe(false);
  expect(matchesKeys(press('?', 'Slash', { shiftKey: true }), '?')).toBe(true);
  expect(matchesKeys(press(' ', 'Space', { ctrlKey: true }), 'ctrl+space')).toBe(true);
  expect(matchesKeys(press('ArrowUp', 'ArrowUp', { altKey: true }), 'alt+up')).toBe(true);
  expect(matchesKeys(press('F5', 'F5', { shiftKey: true }), 'f5')).toBe(false);
});

const apple = { apple: true, appleDevice: true } as const;
const pc = { apple: false, appleDevice: false, meta: 'win' } as const;

const labels = (input: string, options: Parameters<typeof parseKeys>[1]) => parseKeys(input, options).map((part) => part.label);

test('mod+shift+k is ⇧⌘K on Apple and Ctrl+Shift+K on a PC', () => {
  expect(labels('mod+shift+k', apple)).toEqual(['⇧', '⌘', 'K']);
  expect(labels('mod+shift+k', pc)).toEqual(['Ctrl', 'Shift', 'K']);
});

test('mod is the key that fires the shortcut (device), the style only draws it', () => {
  const mac = { appleDevice: true } as const;
  const windows = { appleDevice: false, meta: 'win' } as const;
  // Apple device + Apple style
  expect(labels('mod+k', { ...mac, apple: true })).toEqual(['⌘', 'K']);
  expect(spokenKeys(parseKeys('mod+k', { ...mac, apple: true }))).toBe('Command K');
  // Apple device + PC style: still Command, drawn as a word
  expect(labels('mod+k', { ...mac, apple: false })).toEqual(['Cmd', 'K']);
  expect(spokenKeys(parseKeys('mod+k', { ...mac, apple: false }))).toBe('Command K');
  expect(labels('mod+k', { ...mac, apple: false, names: { command: 'Befehl' } })).toEqual(['Befehl', 'K']);
  // PC device + PC style
  expect(labels('mod+k', { ...windows, apple: false })).toEqual(['Ctrl', 'K']);
  expect(spokenKeys(parseKeys('mod+k', { ...windows, apple: false }))).toBe('Control K');
  // PC device + Apple style: still Control, drawn as ⌃
  expect(labels('mod+k', { ...windows, apple: true })).toEqual(['⌃', 'K']);
  expect(spokenKeys(parseKeys('mod+k', { ...windows, apple: true }))).toBe('Control K');
});

test('Apple order is ⌃⌥⇧⌘ whatever the input order', () => {
  const expected = ['⌃', '⌥', '⇧', '⌘', 'K'];
  expect(labels('ctrl+alt+shift+cmd+k', apple)).toEqual(expected);
  expect(labels('k+cmd+shift+option+control', apple)).toEqual(expected);
  expect(labels('shift+cmd+ctrl+alt+k', apple)).toEqual(expected);
});

test('PC order is Ctrl Alt Shift Win whatever the input order', () => {
  expect(labels('meta+shift+alt+ctrl+k', pc)).toEqual(['Ctrl', 'Alt', 'Shift', 'Win', 'K']);
  expect(labels('meta+k', { apple: false, meta: 'super' })).toEqual(['Super', 'K']);
});

test('fn comes first, a repeated modifier shows once, mod is the primary modifier', () => {
  expect(labels('shift+fn+shift', apple)).toEqual(['fn', '⇧']);
  expect(labels('mod+mod+a', pc)).toEqual(['Ctrl', 'A']);
  expect(labels('mod+a', apple)).toEqual(['⌘', 'A']);
});

test('named keys map to glyphs on Apple and words on a PC', () => {
  const names = ['enter', 'escape', 'tab', 'backspace', 'delete', 'space', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown'];
  expect(labels(names.join('+'), apple)).toEqual(['↩', '⎋', '⇥', '⌫', '⌦', 'Space', '↑', '↓', '←', '→', '↖', '↘', '⇞', '⇟']);
  expect(labels(names.join('+'), pc)).toEqual(['Enter', 'Esc', 'Tab', 'Backspace', 'Del', 'Space', '↑', '↓', '←', '→', 'Home', 'End', 'PgUp', 'PgDn']);
});

test('aliases, function keys, the plus key and unknown tokens', () => {
  expect(labels('return+esc+del', apple)).toEqual(['↩', '⎋', '⌦']);
  expect(labels('f1+f19+F5', apple)).toEqual(['F1', 'F19', 'F5']);
  expect(labels('f20', apple)).toEqual(['f20']);
  expect(labels('mod++', apple)).toEqual(['⌘', '+']);
  expect(labels('+', pc)).toEqual(['+']);
  expect(labels('shift+ä', apple)).toEqual(['⇧', 'Ä']);
  expect(labels('', apple)).toEqual([]);
  expect(labels('  mod + K ', apple)).toEqual(['⌘', 'K']);
});

test('the plus alias shows + and is spoken as Plus', () => {
  expect(labels('mod+plus', apple)).toEqual(['⌘', '+']);
  expect(labels('ctrl+PLUS', pc)).toEqual(['Ctrl', '+']);
  expect(parseKeys('mod+plus', apple).map((part) => part.id)).toEqual(['meta', '+']);
  expect(spokenKeys(parseKeys('mod+plus', apple))).toBe('Command Plus');
  expect(spokenKeys(parseKeys('mod++', apple))).toBe('Command Plus');
});

test('keyNames can replace the spoken name of the plus key (the symbol stays)', () => {
  const names = { names: { plus: 'Plus-Taste' } };
  expect(spokenKeys(parseKeys('mod+plus', { ...apple, ...names }))).toBe('Command Plus-Taste');
  expect(spokenKeys(parseKeys('ctrl++', { ...pc, ...names }))).toBe('Control Plus-Taste');
  expect(labels('ctrl++', { ...pc, ...names })).toEqual(['Ctrl', '+']);
});

test('punctuation keys keep their glyph and are spoken by name', () => {
  expect(labels('mod+,', apple)).toEqual(['⌘', ',']);
  expect(spokenKeys(parseKeys('mod+,', apple))).toBe('Command Comma');
  const spoken = (token: string) => spokenKeys(parseKeys(`ctrl+${token}`, pc));
  expect(spoken('.')).toBe('Control Period');
  expect(spoken('/')).toBe('Control Slash');
  expect(spoken('\\')).toBe('Control Backslash');
  expect(spoken(';')).toBe('Control Semicolon');
  expect(spoken("'")).toBe('Control Quote');
  expect(spoken('[')).toBe('Control Left Bracket');
  expect(spoken(']')).toBe('Control Right Bracket');
  expect(spoken('-')).toBe('Control Minus');
  expect(spoken('=')).toBe('Control Equals');
  expect(spoken('`')).toBe('Control Backtick');
  // The word spellings give the same key.
  expect(labels('mod+comma', apple)).toEqual(['⌘', ',']);
  expect(spokenKeys(parseKeys('mod+leftbracket', apple))).toBe('Command Left Bracket');
});

test('keyNames can replace the spoken name of a punctuation key (the glyph stays)', () => {
  const names = { names: { comma: 'Komma', leftbracket: 'Eckige Klammer auf' } };
  expect(spokenKeys(parseKeys('mod+,', { ...apple, ...names }))).toBe('Command Komma');
  expect(spokenKeys(parseKeys('mod+[', { ...pc, ...names }))).toBe('Control Eckige Klammer auf');
  expect(labels('mod+,', { ...apple, ...names })).toEqual(['⌘', ',']);
});

test('spoken text uses the full English names', () => {
  expect(spokenKeys(parseKeys('mod+shift+k', apple))).toBe('Shift Command K');
  expect(spokenKeys(parseKeys('ctrl+alt+shift+cmd+enter', apple))).toBe('Control Option Shift Command Return');
  expect(spokenKeys(parseKeys('ctrl+alt+meta+escape', pc))).toBe('Control Alt Windows Escape');
  expect(spokenKeys(parseKeys('backspace+delete+up+pagedown', apple))).toBe('Delete Forward Delete Up Arrow Page Down');
  expect(spokenKeys(parseKeys('backspace+delete', pc))).toBe('Backspace Delete');
});

test('keyNames replaces the spoken name and the PC word, and keeps the Apple glyph', () => {
  const names = { shift: 'Umschalt', command: 'Befehl', control: 'Strg' };
  expect(spokenKeys(parseKeys('mod+shift+k', { ...apple, names }))).toBe('Umschalt Befehl K');
  expect(labels('mod+shift+k', { ...apple, names })).toEqual(['⇧', '⌘', 'K']);
  expect(labels('mod+shift+k', { ...pc, names })).toEqual(['Strg', 'Umschalt', 'K']);
  expect(spokenKeys(parseKeys('mod+shift+k', { ...pc, names }))).toBe('Strg Umschalt K');
});

test('modifier flags', () => {
  expect(parseKeys('mod+k', apple).map((part) => part.modifier)).toEqual([true, false]);
});
