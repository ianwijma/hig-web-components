// Unit tests for the on-screen keyboard inset (S11) with a fake visualViewport. No browser needed. Run with Bun 1.4.5.
import { expect, test } from 'bun:test';
import {
  isKeyboardOpen,
  KEYBOARD_INSET_PROPERTY,
  MIN_KEYBOARD_HEIGHT,
  readKeyboardInset,
  trackKeyboardInset,
  type KeyboardInsetView,
} from '../../packages/core/src/layout/keyboard-inset';

/** A visual viewport that counts its listeners. */
class FakeViewport extends EventTarget {
  height: number;
  offsetTop = 0;
  listeners = 0;

  constructor(height: number) {
    super();
    this.height = height;
  }

  override addEventListener(...args: Parameters<EventTarget['addEventListener']>): void {
    this.listeners++;
    super.addEventListener(...args);
  }

  override removeEventListener(...args: Parameters<EventTarget['removeEventListener']>): void {
    this.listeners--;
    super.removeEventListener(...args);
  }
}

interface FakeHost {
  readonly values: Map<string, string>;
  readonly style: { setProperty(name: string, value: string): void; removeProperty(name: string): void };
}

function fakeHost(): FakeHost & HTMLElement {
  const values = new Map<string, string>();
  const host: FakeHost = {
    values,
    style: {
      setProperty: (name, value) => void values.set(name, value),
      removeProperty: (name) => void values.delete(name),
    },
  };
  return host as unknown as FakeHost & HTMLElement;
}

const viewOf = (innerHeight: number, viewport: FakeViewport | null): KeyboardInsetView => ({ innerHeight, visualViewport: viewport });

test('nothing runs at import: the module loads without a window', () => {
  expect(typeof window).toBe('undefined');
  expect(KEYBOARD_INSET_PROPERTY).toBe('--glass-env-keyboard-inset');
});

test('read: layout height minus visual height minus the offset, never below 0', () => {
  expect(readKeyboardInset(viewOf(800, null))).toBe(0);
  expect(readKeyboardInset(viewOf(800, new FakeViewport(800)))).toBe(0);
  expect(readKeyboardInset(viewOf(800, new FakeViewport(500)))).toBe(300);
  const scrolled = new FakeViewport(500);
  scrolled.offsetTop = 100;
  expect(readKeyboardInset(viewOf(800, scrolled))).toBe(200);
  // A visual viewport taller than the layout one (a rounding or an overscroll) is no keyboard.
  expect(readKeyboardInset(viewOf(800, new FakeViewport(810)))).toBe(0);
  expect(readKeyboardInset(viewOf(800, new FakeViewport(Number.NaN)))).toBe(0);
  // Whole pixels.
  expect(readKeyboardInset(viewOf(800, new FakeViewport(499.6)))).toBe(300);
});

test('open (S26): a keyboard counts, a pinch zoom, a browser bar and a missing visual viewport do not', () => {
  const zoomed = (height: number, scale: number, innerHeight = 800, clientHeight = 800) => ({
    innerHeight,
    visualViewport: Object.assign(new FakeViewport(height / scale), { scale }),
    document: { documentElement: { clientHeight } },
  });
  expect(isKeyboardOpen(viewOf(800, null))).toBe(false);
  expect(isKeyboardOpen(viewOf(800, new FakeViewport(800)))).toBe(false);
  expect(isKeyboardOpen(viewOf(800, new FakeViewport(500)))).toBe(true);
  expect(isKeyboardOpen(viewOf(800, new FakeViewport(800 - MIN_KEYBOARD_HEIGHT)))).toBe(true);
  expect(isKeyboardOpen(viewOf(800, new FakeViewport(801 - MIN_KEYBOARD_HEIGHT)))).toBe(false);
  // The zoom is taken out, with and without a keyboard.
  expect(isKeyboardOpen(zoomed(800, 2))).toBe(false);
  expect(isKeyboardOpen(zoomed(500, 2))).toBe(true);
  // A browser whose `innerHeight` follows the zoom: the document element still has the layout height.
  expect(isKeyboardOpen(zoomed(500, 2, 250))).toBe(true);
});

test('track: writes the inset at the start and on resize and scroll of the visual viewport, only when it changed', () => {
  const viewport = new FakeViewport(800);
  const host = fakeHost();
  const seen: number[] = [];
  const stop = trackKeyboardInset(host, { view: viewOf(800, viewport), onChange: (inset) => seen.push(inset) });
  expect(host.values.get(KEYBOARD_INSET_PROPERTY)).toBe('0px');
  expect(seen).toEqual([0]);

  // The keyboard opens.
  viewport.height = 500;
  viewport.dispatchEvent(new Event('resize'));
  expect(host.values.get(KEYBOARD_INSET_PROPERTY)).toBe('300px');

  // iOS Safari scrolls the visual viewport.
  viewport.offsetTop = 40;
  viewport.dispatchEvent(new Event('scroll'));
  expect(host.values.get(KEYBOARD_INSET_PROPERTY)).toBe('260px');

  // The same value again: no write, no callback.
  viewport.dispatchEvent(new Event('scroll'));
  viewport.dispatchEvent(new Event('resize'));
  expect(seen).toEqual([0, 300, 260]);

  // The keyboard closes.
  viewport.height = 800;
  viewport.offsetTop = 0;
  viewport.dispatchEvent(new Event('resize'));
  expect(host.values.get(KEYBOARD_INSET_PROPERTY)).toBe('0px');
  expect(seen).toEqual([0, 300, 260, 0]);
  stop();
});

test('track: stopping removes the listeners and the property; later changes do nothing', () => {
  const viewport = new FakeViewport(800);
  const host = fakeHost();
  const stop = trackKeyboardInset(host, { view: viewOf(800, viewport) });
  expect(viewport.listeners).toBe(2);
  stop();
  expect(viewport.listeners).toBe(0);
  expect(host.values.has(KEYBOARD_INSET_PROPERTY)).toBe(false);
  viewport.height = 400;
  viewport.dispatchEvent(new Event('resize'));
  expect(host.values.has(KEYBOARD_INSET_PROPERTY)).toBe(false);
});

test('track: with no visual viewport the inset is 0px and stopping is safe', () => {
  const host = fakeHost();
  const stop = trackKeyboardInset(host, { view: viewOf(800, null) });
  expect(host.values.get(KEYBOARD_INSET_PROPERTY)).toBe('0px');
  stop();
  expect(host.values.has(KEYBOARD_INSET_PROPERTY)).toBe(false);
});

test('track: two hosts are independent', () => {
  const viewport = new FakeViewport(800);
  const a = fakeHost();
  const b = fakeHost();
  const stopA = trackKeyboardInset(a, { view: viewOf(800, viewport) });
  const stopB = trackKeyboardInset(b, { view: viewOf(800, viewport) });
  viewport.height = 600;
  viewport.dispatchEvent(new Event('resize'));
  expect(a.values.get(KEYBOARD_INSET_PROPERTY)).toBe('200px');
  expect(b.values.get(KEYBOARD_INSET_PROPERTY)).toBe('200px');
  stopA();
  viewport.height = 500;
  viewport.dispatchEvent(new Event('resize'));
  expect(a.values.has(KEYBOARD_INSET_PROPERTY)).toBe(false);
  expect(b.values.get(KEYBOARD_INSET_PROPERTY)).toBe('300px');
  stopB();
});
