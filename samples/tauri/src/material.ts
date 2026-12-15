import type { Window } from '@tauri-apps/api/window';
import { setWindowMaterial, type WindowMaterial } from '@hig-web-components/core/native-window';

/** The material of the sample window: sidebar on macOS, Mica on Windows 11. */
export const SAMPLE_MATERIAL: WindowMaterial = { macos: 'sidebar', windows: 'mica' };

/** Applies the sample material to a Tauri window. The window config needs `transparent: true`. */
export function applySampleMaterial(win: Window): Promise<void> {
  return setWindowMaterial(win, SAMPLE_MATERIAL);
}
