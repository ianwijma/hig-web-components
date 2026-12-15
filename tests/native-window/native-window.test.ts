import { describe, expect, test } from 'bun:test';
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

describe('samples', () => {
  test('the Electron sample sets both materials on a transparent window', async () => {
    const calls: Call[] = [];
    let options: Record<string, unknown> | undefined;
    class MockWindow {
      constructor(opts: Record<string, unknown>) {
        options = opts;
      }
      setVibrancy = (t: string | null) => void calls.push(['setVibrancy', t]);
      setBackgroundMaterial = (m: string) => void calls.push(['setBackgroundMaterial', m]);
      loadFile = async (path: string) => void calls.push(['loadFile', path.endsWith('index.html')]);
    }
    await createSampleWindow(MockWindow as unknown as typeof BrowserWindow);
    expect(calls).toEqual([['setVibrancy', 'sidebar'], ['setBackgroundMaterial', 'mica'], ['loadFile', true]]);
    expect(options?.backgroundColor).toBe('#00000000');
  });

  test('the Tauri sample sets sidebar and mica', async () => {
    const calls: Call[] = [];
    await applySampleMaterial(tauriMock(calls) as unknown as Window);
    expect(calls).toEqual([['setEffects', { effects: ['sidebar', 'mica'] }]]);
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
