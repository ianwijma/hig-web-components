import { fileURLToPath } from 'node:url';
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron';
import { setWindowMaterial, type WindowMaterial } from '@hig-web-components/core/native-window';

/** The material of the sample window: sidebar on macOS, Mica on Windows 11. */
export const SAMPLE_MATERIAL: WindowMaterial = { macos: 'sidebar', windows: 'mica' };

/** Where the page is, next to the compiled file (dist/) one folder up. */
const INDEX_HTML = fileURLToPath(new URL('../index.html', import.meta.url));

/**
 * Creates the sample window with its material and loads the page.
 * The window needs a transparent background to show the material.
 */
export async function createSampleWindow(Ctor: typeof BrowserWindow): Promise<BrowserWindow> {
  const options: BrowserWindowConstructorOptions = { width: 800, height: 600, backgroundColor: '#00000000' };
  const win = new Ctor(options);
  await setWindowMaterial(win, SAMPLE_MATERIAL);
  void win.loadFile(INDEX_HTML);
  return win;
}
