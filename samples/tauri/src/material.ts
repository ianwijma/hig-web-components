import type { Window } from '@tauri-apps/api/window';
import { setWindowMaterial, type WindowMaterial, type WindowMaterialResult } from '@hig-web-components/core/native-window';

/** The material of the sample window: sidebar on macOS, Mica on Windows 11. */
export const SAMPLE_MATERIAL: WindowMaterial = { macos: 'sidebar', windows: 'mica' };

/** The part of an element the sample changes. */
export interface BackgroundTarget {
  style: { background: string };
}

/**
 * Applies the sample material to a Tauri window. The window config needs `transparent: true`.
 *
 * The page is opaque (`Canvas`) until a material is on. The helper detects Linux from the user agent and
 * reports `unsupported-platform`, so the page stays opaque there. It cannot tell Windows 10 from Windows 11
 * in a webview, so Mica on Windows 10 still reports `applied: true`: an app that must support Windows 10
 * should check the Windows build itself.
 */
export async function applySampleMaterial(
  win: Window,
  root: BackgroundTarget = document.documentElement,
): Promise<WindowMaterialResult> {
  root.style.background = 'Canvas';
  const result = await setWindowMaterial(win, SAMPLE_MATERIAL);
  if (result.applied) root.style.background = 'transparent';
  return result;
}
