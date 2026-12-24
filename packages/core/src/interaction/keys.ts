import type { GlassKeyName } from '../config/settings';
import { isApplePlatform } from './key-map';

/** Options of {@link parseKeys}. All are optional. */
export interface GlassKeyOptions {
  /** Show Apple glyphs (⌃⌥⇧⌘) in Apple order. Default: {@link isApplePlatform}. */
  apple?: boolean;
  /** Replacements for the built-in English key names (the `keyNames` setting). They change the spoken text and the PC words. */
  names?: Partial<Record<GlassKeyName, string>>;
  /** True when the device is an Apple device. It decides which key `mod` is (Command or Control), whatever `apple` shows. Default: {@link isApplePlatform}. */
  appleDevice?: boolean;
  /** Name of the meta key on a PC: `win` (Windows) or `super` (Linux). Default: from `navigator.platform`. */
  meta?: 'win' | 'super';
}

/** One key of a shortcut, ready to show. */
export interface GlassKeyPart {
  /** Canonical token: `control`, `alt`, `shift`, `meta`, `fn`, a named key such as `enter`, `f5`, or the character. */
  id: string;
  /** What is shown: a glyph (⌘), a word (Ctrl) or the upper-case character. */
  label: string;
  /** What a screen reader says: the full name (Command), or the character. */
  spoken: string;
  /** True for control, alt, shift, meta and fn. */
  modifier: boolean;
}

type Modifier = 'fn' | 'control' | 'alt' | 'shift' | 'meta';

/** Modifier order of the Apple style (⌃⌥⇧⌘) and of the PC style (Ctrl+Alt+Shift+Win). `fn` goes first in both. */
const MODIFIER_ORDER: readonly Modifier[] = ['fn', 'control', 'alt', 'shift', 'meta'];

/** Tokens that stand for a modifier. `mod` is resolved by the style. */
const MODIFIER_TOKENS: Readonly<Record<string, Modifier | 'mod'>> = {
  mod: 'mod',
  cmd: 'meta',
  command: 'meta',
  meta: 'meta',
  win: 'meta',
  super: 'meta',
  ctrl: 'control',
  control: 'control',
  alt: 'alt',
  option: 'alt',
  opt: 'alt',
  shift: 'shift',
  fn: 'fn',
};

interface KeyDefinition {
  /** Visible glyph or word on Apple. */
  readonly apple: string;
  /** Visible word or glyph on a PC. */
  readonly pc: string;
  /** `keyNames` key and English name on Apple. */
  readonly appleName: readonly [GlassKeyName, string];
  /** `keyNames` key and English name on a PC. */
  readonly pcName: readonly [GlassKeyName, string];
}

const MODIFIER_KEYS: Readonly<Record<Exclude<Modifier, 'meta'>, KeyDefinition>> = {
  fn: { apple: 'fn', pc: 'Fn', appleName: ['fn', 'Function'], pcName: ['fn', 'Function'] },
  control: { apple: '⌃', pc: 'Ctrl', appleName: ['control', 'Control'], pcName: ['control', 'Control'] },
  alt: { apple: '⌥', pc: 'Alt', appleName: ['option', 'Option'], pcName: ['alt', 'Alt'] },
  shift: { apple: '⇧', pc: 'Shift', appleName: ['shift', 'Shift'], pcName: ['shift', 'Shift'] },
};

const NAMED_KEYS: Readonly<Record<string, KeyDefinition>> = {
  enter: { apple: '↩', pc: 'Enter', appleName: ['return', 'Return'], pcName: ['enter', 'Enter'] },
  escape: { apple: '⎋', pc: 'Esc', appleName: ['escape', 'Escape'], pcName: ['escape', 'Escape'] },
  tab: { apple: '⇥', pc: 'Tab', appleName: ['tab', 'Tab'], pcName: ['tab', 'Tab'] },
  backspace: { apple: '⌫', pc: 'Backspace', appleName: ['backspace', 'Delete'], pcName: ['backspace', 'Backspace'] },
  delete: { apple: '⌦', pc: 'Del', appleName: ['delete', 'Forward Delete'], pcName: ['delete', 'Delete'] },
  space: { apple: 'Space', pc: 'Space', appleName: ['space', 'Space'], pcName: ['space', 'Space'] },
  up: { apple: '↑', pc: '↑', appleName: ['up', 'Up Arrow'], pcName: ['up', 'Up Arrow'] },
  down: { apple: '↓', pc: '↓', appleName: ['down', 'Down Arrow'], pcName: ['down', 'Down Arrow'] },
  left: { apple: '←', pc: '←', appleName: ['left', 'Left Arrow'], pcName: ['left', 'Left Arrow'] },
  right: { apple: '→', pc: '→', appleName: ['right', 'Right Arrow'], pcName: ['right', 'Right Arrow'] },
  home: { apple: '↖', pc: 'Home', appleName: ['home', 'Home'], pcName: ['home', 'Home'] },
  end: { apple: '↘', pc: 'End', appleName: ['end', 'End'], pcName: ['end', 'End'] },
  pageup: { apple: '⇞', pc: 'PgUp', appleName: ['pageup', 'Page Up'], pcName: ['pageup', 'Page Up'] },
  pagedown: { apple: '⇟', pc: 'PgDn', appleName: ['pagedown', 'Page Down'], pcName: ['pagedown', 'Page Down'] },
};

/** Other spellings of the named keys. */
const KEY_ALIASES: Readonly<Record<string, string>> = {
  return: 'enter',
  esc: 'escape',
  del: 'delete',
  forwarddelete: 'delete',
  spacebar: 'space',
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  pgup: 'pageup',
  pgdn: 'pagedown',
  pgdown: 'pagedown',
  plus: '+',
  comma: ',',
  period: '.',
  slash: '/',
  backslash: '\\',
  semicolon: ';',
  quote: "'",
  leftbracket: '[',
  rightbracket: ']',
  minus: '-',
  equals: '=',
  backtick: '`',
};

/**
 * Punctuation keys: the character is shown, but a screen reader would skip it at its default punctuation level, so each
 * has an English name for speech. The `keyNames` setting can replace the name (the character stays).
 */
const PUNCTUATION_KEYS: Readonly<Record<string, readonly [GlassKeyName, string]>> = {
  '+': ['plus', 'Plus'],
  ',': ['comma', 'Comma'],
  '.': ['period', 'Period'],
  '/': ['slash', 'Slash'],
  '\\': ['backslash', 'Backslash'],
  ';': ['semicolon', 'Semicolon'],
  "'": ['quote', 'Quote'],
  '[': ['leftbracket', 'Left Bracket'],
  ']': ['rightbracket', 'Right Bracket'],
  '-': ['minus', 'Minus'],
  '=': ['equals', 'Equals'],
  '`': ['backtick', 'Backtick'],
};

const FUNCTION_KEY = /^f(1[0-9]|[1-9])$/;

/** Name of the meta key on a PC. Read lazily, not at import. */
function pcMetaName(): 'win' | 'super' {
  return /win/i.test(globalThis.navigator?.platform ?? '') ? 'win' : 'super';
}

/** Splits `mod+shift+k` into tokens. A trailing `+` (`mod++`) or a lone `+` is the plus key. */
function tokenize(input: string): string[] {
  let rest = input.trim();
  const tokens: string[] = [];
  if (rest.endsWith('+')) {
    tokens.push('+');
    rest = rest.slice(0, -1);
    if (rest.endsWith('+')) rest = rest.slice(0, -1);
  }
  const head = rest
    .split('+')
    .map((token) => token.trim())
    .filter((token) => token !== '');
  return [...head, ...tokens];
}

function named(definition: KeyDefinition, id: string, modifier: boolean, apple: boolean, names: GlassKeyOptions['names']): GlassKeyPart {
  const [nameKey, defaultName] = apple ? definition.appleName : definition.pcName;
  const override = names?.[nameKey];
  return {
    id,
    // The glyph stays on Apple; a PC shows the word, so a replaced name shows there too.
    label: apple ? definition.apple : (override ?? definition.pc),
    spoken: override ?? defaultName,
    modifier,
  };
}

/**
 * Turns a shortcut such as `mod+shift+k` into the keys to show, in display order.
 *
 * Tokens (case does not matter): `mod` (Command on an Apple device, Control elsewhere, whatever the style), `cmd` / `command` / `meta` / `win` / `super`,
 * `ctrl` / `control`, `alt` / `option`, `shift`, `fn`, named keys (`enter`, `escape`, `tab`, `backspace`, `delete`, `space`,
 * `up`, `down`, `left`, `right`, `home`, `end`, `pageup`, `pagedown`, `f1` to `f19`), punctuation words (`plus`, `comma`, `period`, `slash`, `backslash`, `semicolon`, `quote`, `leftbracket`,
 * `rightbracket`, `minus`, `equals`, `backtick`) or a single character. Anything else
 * is shown as written.
 *
 * The order is fixed, whatever the input order: modifiers first (`fn`, then ⌃ ⌥ ⇧ ⌘ on Apple, Ctrl Alt Shift Win elsewhere),
 * then the other keys as given. A modifier named twice shows once. An empty input gives no keys.
 */
export function parseKeys(input: string, options: GlassKeyOptions = {}): GlassKeyPart[] {
  const apple = options.apple ?? isApplePlatform();
  const meta = options.meta ?? pcMetaName();
  const appleDevice = options.appleDevice ?? isApplePlatform();
  // `mod` is the key that really fires the shortcut (Command on an Apple device, Control elsewhere). The style only draws it.
  let modIsCommand = false;
  const modifiers = new Set<Modifier>();
  const keys: GlassKeyPart[] = [];
  for (const token of tokenize(input)) {
    const lower = token.toLowerCase();
    const modifier = MODIFIER_TOKENS[lower];
    if (modifier) {
      if (modifier === 'mod') {
        modifiers.add(appleDevice ? 'meta' : 'control');
        if (appleDevice) modIsCommand = true;
      } else modifiers.add(modifier);
      continue;
    }
    const id = KEY_ALIASES[lower] ?? lower;
    const definition = NAMED_KEYS[id];
    const punctuation = Object.hasOwn(PUNCTUATION_KEYS, id) ? PUNCTUATION_KEYS[id] : undefined;
    if (punctuation) keys.push({ id, label: id, spoken: options.names?.[punctuation[0]] ?? punctuation[1], modifier: false });
    else if (definition) keys.push(named(definition, id, false, apple, options.names));
    else if (FUNCTION_KEY.test(id)) keys.push({ id, label: id.toUpperCase(), spoken: id.toUpperCase(), modifier: false });
    else {
      const shown = Array.from(token).length === 1 ? token.toUpperCase() : token;
      keys.push({ id: Array.from(token).length === 1 ? lower : token, label: shown, spoken: shown, modifier: false });
    }
  }
  const parts: GlassKeyPart[] = [];
  for (const modifier of MODIFIER_ORDER) {
    if (!modifiers.has(modifier)) continue;
    if (modifier === 'meta') {
      const definition: KeyDefinition = apple || modIsCommand
        ? { apple: '⌘', pc: 'Cmd', appleName: ['command', 'Command'], pcName: ['command', 'Command'] }
        : meta === 'win'
          ? { apple: '', pc: 'Win', appleName: ['win', 'Windows'], pcName: ['win', 'Windows'] }
          : { apple: '', pc: 'Super', appleName: ['super', 'Super'], pcName: ['super', 'Super'] };
      parts.push(named(definition, 'meta', true, apple, options.names));
    } else parts.push(named(MODIFIER_KEYS[modifier], modifier, true, apple, options.names));
  }
  return [...parts, ...keys];
}

/**
 * True when a `keydown` is the shortcut `keys` (`mod+k`, the same text as {@link parseKeys}): exactly its modifiers and its one key.
 *
 * The key is compared by the character it types. Where that is not the letter or digit on the key (a Cyrillic or Greek layout,
 * Option on a Mac, Shift with a digit) the place of the key counts, so `mod+k` works on every layout. Shift is not compared for a
 * character that needs it, such as `?`. `fn` is ignored: the browser does not report it.
 */
export function matchesKeys(event: KeyboardEvent, keys: string): boolean {
  // The autofill of Chrome sends a plain `Event` named `keydown`, without a key.
  if (typeof event.key !== 'string' || typeof event.code !== 'string') return false;
  const parts = parseKeys(keys);
  const wanted = parts.filter((part) => !part.modifier);
  if (wanted.length !== 1) return false;
  const { id } = wanted[0]!;
  const typed = event.key === ' ' ? 'space' : event.key.toLowerCase();
  const byCharacter = (KEY_ALIASES[typed] ?? typed) === id;
  const isPlace = event.code === `Key${id.toUpperCase()}` || event.code === `Digit${id}`;
  const typesOther = /[^\x20-\x7e]/.test(event.key) || (event.shiftKey && event.code.startsWith('Digit'));
  if (!byCharacter && !(isPlace && typesOther)) return false;
  const has = (modifier: Modifier): boolean => parts.some((part) => part.id === modifier);
  const shiftCounts = has('shift') || !byCharacter || id.length > 1 || /[\p{L}\p{N}]/u.test(id);
  return event.ctrlKey === has('control') && event.altKey === has('alt') && event.metaKey === has('meta') && (!shiftCounts || event.shiftKey === has('shift'));
}

/** The text a screen reader says for a shortcut: the key names in order, such as `Command Shift K`. */
export function spokenKeys(parts: readonly GlassKeyPart[]): string {
  return parts.map((part) => part.spoken).join(' ');
}
