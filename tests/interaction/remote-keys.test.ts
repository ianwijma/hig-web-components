// The remote key map: every key and key code, modifiers and IME ignored (G28). Pure, so plain objects are events.
import { describe, expect, test } from 'bun:test';
import { remoteAction, REMOTE_KEY_CODES, REMOTE_KEYS, type GlassRemoteAction } from '../../packages/core/src/interaction/remote-keys';

type Event = Parameters<typeof remoteAction>[0];

function key(name: string, extra: Partial<Event> = {}): Event {
  return { key: name, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, isComposing: false, ...extra };
}

describe('remote keys by name', () => {
  const expected: Record<string, GlassRemoteAction> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Enter: 'select',
    Escape: 'back',
    BrowserBack: 'back',
    GoBack: 'back',
    MediaPlayPause: 'playPause',
    MediaPlay: 'play',
    MediaPause: 'pause',
    MediaStop: 'stop',
    MediaFastForward: 'fastForward',
    MediaRewind: 'rewind',
    MediaTrackNext: 'nextTrack',
    MediaTrackPrevious: 'previousTrack',
  };
  for (const [name, action] of Object.entries(expected)) {
    test(`${name} is ${action}`, () => expect(remoteAction(key(name))).toBe(action));
  }
  test('the table has exactly these keys', () => expect({ ...REMOTE_KEYS } as Record<string, GlassRemoteAction>).toEqual(expected));
});

describe('remote keys by key code', () => {
  const expected: Record<number, GlassRemoteAction> = {
    37: 'left',
    38: 'up',
    39: 'right',
    40: 'down',
    13: 'select',
    461: 'back',
    10009: 'back',
    415: 'play',
    19: 'pause',
    10252: 'playPause',
    413: 'stop',
    417: 'fastForward',
    412: 'rewind',
  };
  for (const [code, action] of Object.entries(expected)) {
    test(`Unidentified with ${code} is ${action}`, () => expect(remoteAction(key('Unidentified', { keyCode: Number(code) }))).toBe(action));
  }
  test('the table has exactly these codes', () => expect({ ...REMOTE_KEY_CODES }).toEqual(expected));
  test('an unknown key name falls back to the code', () => expect(remoteAction(key('XF86Back', { keyCode: 461 }))).toBe('back'));
  test('a known key name wins over a different code', () => expect(remoteAction(key('ArrowUp', { keyCode: 40 }))).toBe('up'));
});

describe('keys that are not remote keys', () => {
  test('unknown name and code', () => expect(remoteAction(key('a', { keyCode: 65 }))).toBeUndefined());
  test('Unidentified with an unknown code', () => expect(remoteAction(key('Unidentified', { keyCode: 999 }))).toBeUndefined());
  test('an inherited object member is not a key', () => {
    expect(remoteAction(key('constructor'))).toBeUndefined();
    expect(remoteAction(key('toString', { keyCode: 0 }))).toBeUndefined();
  });
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey'] as const) {
    test(`${modifier} ignores a key name`, () => expect(remoteAction(key('ArrowLeft', { [modifier]: true }))).toBeUndefined());
    test(`${modifier} ignores a key code`, () => expect(remoteAction(key('Unidentified', { keyCode: 461, [modifier]: true }))).toBeUndefined());
  }
  test('IME composition is ignored', () => {
    expect(remoteAction(key('Enter', { isComposing: true }))).toBeUndefined();
    expect(remoteAction(key('Enter', { keyCode: 229 }))).toBeUndefined();
  });
  test('Shift does not matter', () => expect(remoteAction({ ...key('ArrowRight'), shiftKey: true } as Event)).toBe('right'));
});
