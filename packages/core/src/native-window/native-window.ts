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

/**
 * The outcome of `setWindowMaterial`. `applied: true` means a native method was called and did not throw,
 * on a platform that is not known to lack the material; it is not proof that the OS shows one (Tauri on
 * Windows 10 cannot be told apart, see the fallback note of `setWindowMaterial`).
 * `reason` is one of:
 * - `'no-material'`: `material` has no value for any platform the helper can send (for example `{}`).
 * - `'unsupported-platform'`: the detected platform has no material (Linux, Electron on Windows before
 *   11 22H2) or `material` has no value for it (`{ macos }` on Windows). Nothing was called.
 * - `'method-missing'`: Electron window without the method for the given platform keys.
 * - `'failed'`: the native call threw or rejected; the error is in `error`.
 *
 * @example
 * const result: WindowMaterialResult = await setWindowMaterial(win, { windows: 'mica' });
 */
export type WindowMaterialResult =
  | { applied: true }
  | { applied: false; reason: 'no-material' | 'unsupported-platform' | 'method-missing' | 'failed'; error?: unknown };

type DetectedPlatform = 'macos' | 'windows' | 'linux' | 'unknown';

/** The oldest Windows build with `setBackgroundMaterial` (Windows 11 22H2), per the Electron docs. */
const MIN_WINDOWS_BUILD = 22621;

interface PlatformGlobals {
  process?: { platform?: unknown; getSystemVersion?: unknown };
  navigator?: { userAgent?: unknown };
}

/**
 * Best-effort platform, read when called (never at load). Each read is guarded, so a missing global gives
 * `'unknown'`. With `electron` it reads `process.platform` first, and on Windows the build number, where a
 * build before 22621 gives `'windows-old'`. Otherwise (and as a fallback) it reads the user agent.
 */
function detectPlatform(electron: boolean): DetectedPlatform | 'windows-old' {
  try {
    const g = globalThis as PlatformGlobals;
    if (electron) {
      const proc = g.process;
      const platform = proc?.platform;
      if (platform === 'linux') return 'linux';
      if (platform === 'darwin') return 'macos';
      if (platform === 'win32') {
        const version = typeof proc?.getSystemVersion === 'function' ? String((proc.getSystemVersion as () => unknown)()) : '';
        const build = Number(version.split('.')[2]);
        return Number.isFinite(build) && build < MIN_WINDOWS_BUILD ? 'windows-old' : 'windows';
      }
    }
    const ua = g.navigator?.userAgent;
    if (typeof ua !== 'string') return 'unknown';
    if (/Windows/.test(ua)) return 'windows';
    if (/Macintosh|Mac OS X/.test(ua)) return 'macos';
    if (/Linux|X11/.test(ua)) return 'linux';
  } catch {
    // A global that throws on access counts as not detected.
  }
  return 'unknown';
}

/** Whether a call can show a material: false only when the platform is known and has none for `material`. */
function platformHasMaterial(platform: DetectedPlatform | 'windows-old', material: WindowMaterial): boolean {
  if (platform === 'linux' || platform === 'windows-old') return false;
  if (platform === 'macos') return material.macos !== undefined;
  if (platform === 'windows') return material.windows !== undefined;
  return true;
}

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
 * Fallback: the helper detects the platform best-effort, at call time only (never when the module loads),
 * and every read of a global is guarded, so a missing global never throws:
 * - Electron main: `process.platform`, and on Windows `process.getSystemVersion()` (the build number, the
 *   third part of `10.0.22631`). Electron supports `setBackgroundMaterial` only on Windows 11 22H2 (build
 *   22621) and up, so an older build gives `'unsupported-platform'`.
 * - Tauri webview: `navigator.userAgent`. It tells Linux, macOS and Windows apart, but not Windows 10 from
 *   Windows 11 (both say `NT 10.0`). On Tauri the result on Windows 10 is still `applied: true` and the page
 *   stays transparent with nothing behind it; an app that must support Windows 10 has to check the Windows
 *   build itself, for example in its Rust code.
 * - On a detected Linux window, or when `material` has no value for the detected platform (`{ macos }` on
 *   Windows, `{ windows }` on macOS), nothing is called and the result is `'unsupported-platform'`.
 * - When the platform cannot be detected, the helper calls the native methods and returns `applied: true`.
 *
 * `applied: true` therefore means a native method ran without error, on a platform that is not known to lack
 * the material. Pattern: give the page an opaque background first, and make it transparent only when
 * `applied` is true.
 *
 * @param win - An Electron window (main process), a bridge with the same methods, or a Tauri 2 window.
 * @param material - The material for each platform.
 * @returns A promise of a {@link WindowMaterialResult}. It does not reject when the native call fails: that is
 *   `{ applied: false, reason: 'failed' }`.
 * @throws {TypeError} When `win` is neither an Electron nor a Tauri window.
 * @example
 * const result = await setWindowMaterial(win, { macos: 'sidebar', windows: 'mica' });
 * if (!result.applied) document.documentElement.style.background = 'Canvas'; // opaque fallback
 */
export async function setWindowMaterial(win: NativeWindowLike, material: WindowMaterial): Promise<WindowMaterialResult> {
  try {
    if (isTauri(win)) {
      const effects = [material.macos ? MAC_TO_TAURI[material.macos] : undefined, material.windows].filter(
        (effect): effect is string => Boolean(effect),
      );
      if (effects.length === 0) return { applied: false, reason: 'no-material' };
      if (!platformHasMaterial(detectPlatform(false), material)) return { applied: false, reason: 'unsupported-platform' };
      await win.setEffects({ effects });
      return { applied: true };
    }
    if (isElectron(win)) {
      if (material.macos === undefined && material.windows === undefined) return { applied: false, reason: 'no-material' };
      if (!platformHasMaterial(detectPlatform(true), material)) return { applied: false, reason: 'unsupported-platform' };
      let called = false;
      if (material.macos !== undefined && win.setVibrancy) {
        await win.setVibrancy(material.macos);
        called = true;
      }
      if (material.windows !== undefined && win.setBackgroundMaterial) {
        await win.setBackgroundMaterial(material.windows);
        called = true;
      }
      return called ? { applied: true } : { applied: false, reason: 'method-missing' };
    }
  } catch (error) {
    return { applied: false, reason: 'failed', error };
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
