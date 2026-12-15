import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { BrowserWindow } from 'electron';
import type { Effect, Window } from '@tauri-apps/api/window';
import {
  clearWindowMaterial,
  setWindowMaterial,
  type ElectronWindowLike,
  type MacWindowMaterial,
  type TauriWindowLike,
  type WindowsWindowMaterial,
} from '../../packages/core/src/native-window/native-window';
import { createSampleWindow } from '../../samples/electron/src/window';
import { applySampleMaterial } from '../../samples/tauri/src/material';

type Call = [string, ...unknown[]];

// The helper reads process.platform, process.getSystemVersion and navigator.userAgent when called. Each
// test starts with an undetectable platform (the helper then always calls the native method); `stub`
// sets a platform. The originals are put back after each test.
const processKeys = ['platform', 'getSystemVersion'] as const;
const originals = new Map<string, PropertyDescriptor | undefined>();
function define(target: object, key: string, value: unknown, tag: string) {
  if (!originals.has(tag)) originals.set(tag, Object.getOwnPropertyDescriptor(target, key));
  Object.defineProperty(target, key, { value, configurable: true, writable: true });
}
function stub(opts: { platform?: string; build?: string; userAgent?: string | null }) {
  define(process, 'platform', opts.platform ?? 'aix', 'process.platform');
  define(process, 'getSystemVersion', opts.build === undefined ? undefined : () => `10.0.${opts.build}`, 'process.getSystemVersion');
  define(globalThis, 'navigator', opts.userAgent === null ? undefined : { userAgent: opts.userAgent ?? 'Unknown' }, 'navigator');
}
beforeEach(() => stub({}));
afterEach(() => {
  for (const key of processKeys) restore(process, key, `process.${key}`);
  restore(globalThis, 'navigator', 'navigator');
  originals.clear();
});
function restore(target: object, key: string, tag: string) {
  const original = originals.get(tag);
  if (original) Object.defineProperty(target, key, original);
  else delete (target as Record<string, unknown>)[key];
}

function electronMock(calls: Call[], async = false) {
  const wrap = (name: string) => (...args: unknown[]) => {
    calls.push([name, ...args]);
    return async ? Promise.resolve().then(() => undefined) : undefined;
  };
  return { setVibrancy: wrap('setVibrancy'), setBackgroundMaterial: wrap('setBackgroundMaterial') } as unknown as ElectronWindowLike;
}

function tauriMock(calls: Call[]) {
  return {
    setEffects: async (effects: unknown) => void calls.push(['setEffects', effects]),
    clearEffects: async () => void calls.push(['clearEffects']),
  } satisfies TauriWindowLike;
}

describe('Electron window', () => {
  test('set calls both methods with the material', async () => {
    const calls: Call[] = [];
    await setWindowMaterial(electronMock(calls), { macos: 'sidebar', windows: 'mica' });
    expect(calls).toEqual([['setVibrancy', 'sidebar'], ['setBackgroundMaterial', 'mica']]);
  });

  test('set with nothing changes nothing', async () => {
    const calls: Call[] = [];
    await setWindowMaterial(electronMock(calls), {});
    expect(calls).toEqual([]);
  });

  test('an absent platform key is left untouched', async () => {
    const calls: Call[] = [];
    await setWindowMaterial(electronMock(calls), { macos: 'sidebar' });
    await setWindowMaterial(electronMock(calls), { windows: 'mica' });
    expect(calls).toEqual([['setVibrancy', 'sidebar'], ['setBackgroundMaterial', 'mica']]);
  });

  test('clear removes both', async () => {
    const calls: Call[] = [];
    await clearWindowMaterial(electronMock(calls));
    expect(calls).toEqual([['setVibrancy', null], ['setBackgroundMaterial', 'none']]);
  });

  test('a window with only setBackgroundMaterial works', async () => {
    const calls: Call[] = [];
    const win: ElectronWindowLike = { setBackgroundMaterial: (m) => void calls.push(['setBackgroundMaterial', m]) };
    await setWindowMaterial(win, { macos: 'sidebar', windows: 'acrylic' });
    await clearWindowMaterial(win);
    expect(calls).toEqual([['setBackgroundMaterial', 'acrylic'], ['setBackgroundMaterial', 'none']]);
  });

  test('a bridge that returns promises is awaited', async () => {
    const order: string[] = [];
    const win = {
      setVibrancy: async (type: string | null) => {
        await new Promise((r) => setTimeout(r, 5));
        order.push(`vibrancy:${type}`);
      },
      setBackgroundMaterial: async (m: string) => void order.push(`material:${m}`),
    };
    await setWindowMaterial(win, { macos: 'menu', windows: 'tabbed' });
    expect(order).toEqual(['vibrancy:menu', 'material:tabbed']);
    const calls: Call[] = [];
    await setWindowMaterial(electronMock(calls, true), { macos: 'hud' });
    expect(calls[0]).toEqual(['setVibrancy', 'hud']);
  });
});

describe('Tauri window', () => {
  test('set maps the names and keeps the order', async () => {
    const calls: Call[] = [];
    await setWindowMaterial(tauriMock(calls), { macos: 'header', windows: 'acrylic' });
    expect(calls).toEqual([['setEffects', { effects: ['headerView', 'acrylic'] }]]);
  });

  const table: Array<[MacWindowMaterial, string]> = [
    ['titlebar', 'titlebar'],
    ['selection', 'selection'],
    ['menu', 'menu'],
    ['popover', 'popover'],
    ['sidebar', 'sidebar'],
    ['header', 'headerView'],
    ['sheet', 'sheet'],
    ['window', 'windowBackground'],
    ['hud', 'hudWindow'],
    ['fullscreen-ui', 'fullScreenUI'],
    ['tooltip', 'tooltip'],
    ['content', 'contentBackground'],
    ['under-window', 'underWindowBackground'],
    ['under-page', 'underPageBackground'],
  ];
  test.each(table)('macOS %s maps to %s', async (name, effect) => {
    const calls: Call[] = [];
    await setWindowMaterial(tauriMock(calls), { macos: name });
    expect(calls).toEqual([['setEffects', { effects: [effect] }]]);
  });

  test('Windows names pass through', async () => {
    for (const name of ['mica', 'acrylic', 'tabbed'] as const) {
      const calls: Call[] = [];
      await setWindowMaterial(tauriMock(calls), { windows: name });
      expect(calls).toEqual([['setEffects', { effects: [name] }]]);
    }
  });

  test('set with nothing changes nothing, clear clears the effects', async () => {
    const calls: Call[] = [];
    await setWindowMaterial(tauriMock(calls), {});
    expect(calls).toEqual([]);
    await clearWindowMaterial(tauriMock(calls));
    expect(calls).toEqual([['clearEffects']]);
  });
});

test('an unknown object rejects with a TypeError', async () => {
  const win = {} as unknown as ElectronWindowLike;
  await expect(setWindowMaterial(win, { macos: 'sidebar' })).rejects.toBeInstanceOf(TypeError);
  await expect(clearWindowMaterial(win)).rejects.toThrow(/Electron.*Tauri/);
});

describe('result', () => {
  test('Electron: applied when a native method was called', async () => {
    expect(await setWindowMaterial(electronMock([]), { macos: 'sidebar', windows: 'mica' })).toEqual({ applied: true });
    expect(await setWindowMaterial(electronMock([]), { windows: 'mica' })).toEqual({ applied: true });
  });

  test('Tauri: applied when setEffects resolved', async () => {
    expect(await setWindowMaterial(tauriMock([]), { macos: 'sidebar' })).toEqual({ applied: true });
  });

  test('no material given: not applied, nothing called', async () => {
    const calls: Call[] = [];
    expect(await setWindowMaterial(electronMock(calls), {})).toEqual({ applied: false, reason: 'no-material' });
    expect(await setWindowMaterial(tauriMock(calls), {})).toEqual({ applied: false, reason: 'no-material' });
    expect(calls).toEqual([]);
  });

  test('Electron window without the method for the given key: not applied', async () => {
    const win: ElectronWindowLike = { setBackgroundMaterial: () => undefined };
    expect(await setWindowMaterial(win, { macos: 'sidebar' })).toEqual({ applied: false, reason: 'method-missing' });
  });

  test('a native call that throws or rejects: not applied, with the error', async () => {
    const boom = new Error('boom');
    const sync = await setWindowMaterial({ setVibrancy: () => { throw boom; } }, { macos: 'sidebar' });
    expect(sync).toEqual({ applied: false, reason: 'failed', error: boom });
    const rejecting = { setEffects: () => Promise.reject(boom), clearEffects: async () => undefined };
    expect(await setWindowMaterial(rejecting, { windows: 'mica' })).toEqual({ applied: false, reason: 'failed', error: boom });
  });
});

describe('platform detection', () => {
  const both = { macos: 'sidebar', windows: 'mica' } as const;
  const unsupported = { applied: false, reason: 'unsupported-platform' } as const;

  test('Electron on Linux: not applied, nothing called', async () => {
    stub({ platform: 'linux' });
    const calls: Call[] = [];
    expect(await setWindowMaterial(electronMock(calls), both)).toEqual(unsupported);
    expect(calls).toEqual([]);
  });

  test('Electron on macOS and on Windows 11: applied', async () => {
    stub({ platform: 'darwin' });
    expect(await setWindowMaterial(electronMock([]), both)).toEqual({ applied: true });
    stub({ platform: 'win32', build: '22621' });
    expect(await setWindowMaterial(electronMock([]), both)).toEqual({ applied: true });
    stub({ platform: 'win32', build: '26100' });
    expect(await setWindowMaterial(electronMock([]), { windows: 'acrylic' })).toEqual({ applied: true });
  });

  test('Electron on Windows 10 or before 11 22H2: not applied', async () => {
    const calls: Call[] = [];
    stub({ platform: 'win32', build: '19045' });
    expect(await setWindowMaterial(electronMock(calls), both)).toEqual(unsupported);
    stub({ platform: 'win32', build: '22000' });
    expect(await setWindowMaterial(electronMock(calls), both)).toEqual(unsupported);
    expect(calls).toEqual([]);
  });

  test('Electron on Windows without getSystemVersion: applied (build unknown)', async () => {
    stub({ platform: 'win32' });
    expect(await setWindowMaterial(electronMock([]), both)).toEqual({ applied: true });
  });

  test('a key for the other platform only: not applied', async () => {
    stub({ platform: 'win32', build: '22631' });
    expect(await setWindowMaterial(electronMock([]), { macos: 'sidebar' })).toEqual(unsupported);
    stub({ platform: 'darwin' });
    expect(await setWindowMaterial(electronMock([]), { windows: 'mica' })).toEqual(unsupported);
    stub({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64)' });
    expect(await setWindowMaterial(tauriMock([]), { macos: 'sidebar' })).toEqual(unsupported);
  });

  test('Tauri reads the user agent', async () => {
    const calls: Call[] = [];
    stub({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' });
    expect(await setWindowMaterial(tauriMock(calls), both)).toEqual(unsupported);
    expect(calls).toEqual([]);
    stub({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)' });
    expect(await setWindowMaterial(tauriMock(calls), both)).toEqual({ applied: true });
    // Windows 10 and 11 both say NT 10.0: the helper cannot tell, so it reports applied.
    stub({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' });
    expect(await setWindowMaterial(tauriMock(calls), both)).toEqual({ applied: true });
    expect(calls).toHaveLength(2);
  });

  test('no detectable platform keeps calling the native method', async () => {
    stub({ userAgent: null });
    expect(await setWindowMaterial(tauriMock([]), both)).toEqual({ applied: true });
    expect(await setWindowMaterial(electronMock([]), both)).toEqual({ applied: true });
  });

  test('a global that throws on access never throws out of the helper', async () => {
    define(globalThis, 'navigator', new Proxy({}, { get: () => { throw new Error('no'); } }), 'navigator');
    expect(await setWindowMaterial(tauriMock([]), both)).toEqual({ applied: true });
  });
});

describe('samples', () => {
  class MockWindow {
    static calls: Call[] = [];
    static options: Record<string, unknown> | undefined;
    constructor(opts: Record<string, unknown>) {
      MockWindow.options = opts;
      MockWindow.calls = [];
    }
    setVibrancy = (t: string | null) => void MockWindow.calls.push(['setVibrancy', t]);
    setBackgroundMaterial = (m: string) => void MockWindow.calls.push(['setBackgroundMaterial', m]);
    loadFile = async (path: string) => void MockWindow.calls.push(['loadFile', path.endsWith('index.html')]);
    webContents = { insertCSS: async (css: string) => void MockWindow.calls.push(['insertCSS', css.includes('transparent')]) };
  }

  test('the Electron sample sets both materials, then makes the page transparent', async () => {
    stub({ platform: 'win32', build: '22631' });
    await createSampleWindow(MockWindow as unknown as typeof BrowserWindow);
    expect(MockWindow.calls).toEqual([['setVibrancy', 'sidebar'], ['setBackgroundMaterial', 'mica'], ['loadFile', true], ['insertCSS', true]]);
    expect(MockWindow.options?.backgroundColor).toBe('#00000000');
  });

  test('the Electron sample keeps the opaque page on Linux and on Windows 10', async () => {
    stub({ platform: 'linux' });
    await createSampleWindow(MockWindow as unknown as typeof BrowserWindow);
    expect(MockWindow.calls).toEqual([['loadFile', true]]);
    stub({ platform: 'win32', build: '19045' });
    await createSampleWindow(MockWindow as unknown as typeof BrowserWindow);
    expect(MockWindow.calls).toEqual([['loadFile', true]]);
  });

  test('the Tauri sample sets sidebar and mica and makes the page transparent', async () => {
    stub({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' });
    const calls: Call[] = [];
    const root = { style: { background: '' } };
    const result = await applySampleMaterial(tauriMock(calls) as unknown as Window, root);
    expect(calls).toEqual([['setEffects', { effects: ['sidebar', 'mica'] }]]);
    expect(result).toEqual({ applied: true });
    expect(root.style.background).toBe('transparent');
  });

  test('the Tauri sample keeps the opaque page when no material is applied', async () => {
    const calls: Call[] = [];
    const root = { style: { background: '' } };
    stub({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' });
    const linux = await applySampleMaterial(tauriMock(calls) as unknown as Window, root);
    expect(linux).toEqual({ applied: false, reason: 'unsupported-platform' });
    expect(calls).toEqual([]);
    expect(root.style.background).toBe('Canvas');
    stub({ userAgent: 'Macintosh' });
    const failing = { setEffects: () => Promise.reject(new Error('x')), clearEffects: async () => undefined };
    const result = await applySampleMaterial(failing as unknown as Window, root);
    expect(result.applied).toBe(false);
    expect(root.style.background).toBe('Canvas');
  });
});

// Compile-time checks. They run in the root `tsc`; the values are never used.
type Assert<T extends true> = T;
type ElectronVibrancy = Exclude<Parameters<BrowserWindow['setVibrancy']>[0], null>;
type ElectronMaterial = Parameters<BrowserWindow['setBackgroundMaterial']>[0];
type MappedTauri = 'titlebar' | 'selection' | 'menu' | 'popover' | 'sidebar' | 'headerView' | 'sheet' | 'windowBackground'
  | 'hudWindow' | 'fullScreenUI' | 'tooltip' | 'contentBackground' | 'underWindowBackground' | 'underPageBackground'
  | WindowsWindowMaterial;
export type TypeChecks = [
  Assert<BrowserWindow extends ElectronWindowLike ? true : false>,
  Assert<Window extends TauriWindowLike ? true : false>,
  Assert<MacWindowMaterial extends ElectronVibrancy ? true : false>,
  Assert<WindowsWindowMaterial extends ElectronMaterial ? true : false>,
  Assert<MappedTauri extends `${Effect}` ? true : false>,
];
