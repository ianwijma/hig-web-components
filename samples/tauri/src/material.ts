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
 * The page is opaque (`Canvas`) until a material is on. The helper cannot see the OS, so the app checks
 * it too: only macOS and Windows have a material here, Linux stays opaque. On Windows 10 Mica does not
 * show, and the helper cannot tell: an app that must support it should check the Windows build itself.
 */
export async function applySampleMaterial(
  win: Window,
  root: BackgroundTarget = document.documentElement,
  userAgent: string = navigator.userAgent,
): Promise<WindowMaterialResult> {
  root.style.background = 'Canvas';
  if (!/Mac|Windows/.test(userAgent)) return { applied: false, reason: 'no-material' };
  const result = await setWindowMaterial(win, SAMPLE_MATERIAL);
  if (result.applied) root.style.background = 'transparent';
  return result;
}
