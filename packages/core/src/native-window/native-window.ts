/**
 * Optional helper that sets the native window material (vibrancy, Mica, Acrylic) in Electron and Tauri.
 *
 * The library never imports `electron` or `@tauri-apps/*`. The app passes its own window object and the
 * helper tells the two apart by the methods it has. Nothing runs when this module is imported.
 */

/**
 * A macOS material (NSVisualEffectView). The names are the ones of Electron `setVibrancy`.
 *
 * @example
 * const material: MacWindowMaterial = 'sidebar';
 */
export type MacWindowMaterial =
  | 'titlebar'
  | 'selection'
  | 'menu'
  | 'popover'
  | 'sidebar'
  | 'header'
  | 'sheet'
  | 'window'
  | 'hud'
  | 'fullscreen-ui'
  | 'tooltip'
  | 'content'
  | 'under-window'
  | 'under-page';

/**
 * A Windows 11 material.
 *
 * @example
 * const material: WindowsWindowMaterial = 'mica';
 */
export type WindowsWindowMaterial = 'mica' | 'acrylic' | 'tabbed';

/**
 * The material to use on each platform. A platform that is left out is left untouched.
 * Linux has no field: nothing happens there (D: Q22).
 *
 * @example
 * const material: WindowMaterial = { macos: 'sidebar', windows: 'mica' };
 */
export interface WindowMaterial {
  /** Material on macOS. */
  macos?: MacWindowMaterial;
  /** Material on Windows 11. */
  windows?: WindowsWindowMaterial;
}

/**
 * The shape of an Electron `BrowserWindow` (main process), or of a bridge object with the same methods.
 * A method may return a promise. A method that is missing is skipped.
 *
 * @example
 * const win: ElectronWindowLike = new BrowserWindow({ backgroundColor: '#00000000' });
 */
export interface ElectronWindowLike {
  /** Sets the macOS vibrancy. `null` removes it. */
  setVibrancy?(type: string | null): void;
  /** Sets the Windows 11 background material. `'none'` removes it. */
  setBackgroundMaterial?(material: string): void;
}

/**
 * The shape of a Tauri 2 `Window` from `@tauri-apps/api/window`.
 *
 * @example
 * const win: TauriWindowLike = getCurrentWindow();
 */
export interface TauriWindowLike {
  /** Applies window effects. */
  setEffects(effects: { effects: string[] }): Promise<void>;
  /** Removes all window effects. */
  clearEffects(): Promise<void>;
}

/**
 * Any window object the helper accepts: an Electron window or a Tauri window.
 *
 * @example
 * const win: NativeWindowLike = getCurrentWindow();
 */
export type NativeWindowLike = ElectronWindowLike | TauriWindowLike;

/** Tauri `Effect` value for each macOS material. */
const MAC_TO_TAURI: Record<MacWindowMaterial, string> = {
  titlebar: 'titlebar',
  selection: 'selection',
  menu: 'menu',
  popover: 'popover',
  sidebar: 'sidebar',
  header: 'headerView',
  sheet: 'sheet',
  window: 'windowBackground',
  hud: 'hudWindow',
  'fullscreen-ui': 'fullScreenUI',
  tooltip: 'tooltip',
  content: 'contentBackground',
  'under-window': 'underWindowBackground',
  'under-page': 'underPageBackground',
};

function isTauri(win: NativeWindowLike): win is TauriWindowLike {
  return typeof (win as Partial<TauriWindowLike>).setEffects === 'function';
}

function isElectron(win: NativeWindowLike): win is ElectronWindowLike {
  const w = win as ElectronWindowLike;
  return typeof w.setVibrancy === 'function' || typeof w.setBackgroundMaterial === 'function';
}

function unsupported(): TypeError {
  return new TypeError(
    'Unsupported window object. Expected an Electron window (setVibrancy or setBackgroundMaterial) or a Tauri window (setEffects and clearEffects).',
  );
}

/**
 * Sets the native material of a window. On Electron it calls `setVibrancy` and `setBackgroundMaterial`,
 * on Tauri it calls `setEffects`. A platform key that is absent from `material` is left untouched: on
 * Electron, `{ macos }` does not change the Windows material and `{ windows }` does not change the vibrancy,
 * and `{}` does nothing. Use `clearWindowMaterial` to remove a material. On Tauri, `setEffects` replaces the
 * whole effect list, so the effects given in one call are the complete list; Tauri picks the effect that the
 * current OS supports. The page needs a transparent background to show the material.
 *
 * @param win - An Electron window (main process), a bridge with the same methods, or a Tauri 2 window.
 * @param material - The material for each platform.
 * @returns A promise that resolves when the window has applied the material.
 * @throws {TypeError} When `win` is neither an Electron nor a Tauri window.
 * @example
 * await setWindowMaterial(win, { macos: 'sidebar', windows: 'mica' });
 */
export async function setWindowMaterial(win: NativeWindowLike, material: WindowMaterial): Promise<void> {
  if (isTauri(win)) {
    const effects = [material.macos ? MAC_TO_TAURI[material.macos] : undefined, material.windows].filter(
      (effect): effect is string => Boolean(effect),
    );
    if (effects.length > 0) await win.setEffects({ effects });
    return;
  }
  if (isElectron(win)) {
    if (material.macos !== undefined) await win.setVibrancy?.(material.macos);
    if (material.windows !== undefined) await win.setBackgroundMaterial?.(material.windows);
    return;
  }
  throw unsupported();
}

/**
 * Removes the native material of a window. What it sets per platform:
 * - Electron: `setVibrancy(null)` and `setBackgroundMaterial('none')`. Electron's own default for a new
 *   window is `'auto'`, so clearing is not the same as a window that was never given a material.
 * - Tauri: `clearEffects()`, which removes every effect.
 *
 * @param win - An Electron window (main process), a bridge with the same methods, or a Tauri 2 window.
 * @returns A promise that resolves when the material is removed.
 * @throws {TypeError} When `win` is neither an Electron nor a Tauri window.
 * @example
 * await clearWindowMaterial(win);
 */
export async function clearWindowMaterial(win: NativeWindowLike): Promise<void> {
  if (isTauri(win)) {
    await win.clearEffects();
    return;
  }
  if (isElectron(win)) {
    await win.setVibrancy?.(null);
    await win.setBackgroundMaterial?.('none');
    return;
  }
  throw unsupported();
}
