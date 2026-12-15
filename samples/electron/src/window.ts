import { fileURLToPath } from 'node:url';
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron';
import { setWindowMaterial, type WindowMaterial } from '@hig-web-components/core/native-window';

/** The material of the sample window: sidebar on macOS, Mica on Windows 11. */
export const SAMPLE_MATERIAL: WindowMaterial = { macos: 'sidebar', windows: 'mica' };

/** Where the page is, next to the compiled file (dist/) one folder up. */
const INDEX_HTML = fileURLToPath(new URL('../index.html', import.meta.url));

/** Makes the page transparent so that the material shows. The page is opaque (`Canvas`) without it. */
const TRANSPARENT_PAGE = 'html, body { background: transparent; }';

/**
 * Creates the sample window and loads the page.
 *
 * The page stays opaque (the fallback) unless a material was applied. The helper cannot see the OS, so
 * the app checks it too: only macOS and Windows have a material here, Linux keeps the opaque page. On
 * Windows 10 Mica does not show, and the helper cannot tell: an app that must support it should check the
 * Windows build itself.
 */
export async function createSampleWindow(
  Ctor: typeof BrowserWindow,
  platform: string = process.platform,
): Promise<BrowserWindow> {
  const options: BrowserWindowConstructorOptions = { width: 800, height: 600, backgroundColor: '#00000000' };
  const win = new Ctor(options);
  const hasMaterial = platform === 'darwin' || platform === 'win32';
  const result = hasMaterial ? await setWindowMaterial(win, SAMPLE_MATERIAL) : { applied: false };
  await win.loadFile(INDEX_HTML);
  if (result.applied) await win.webContents.insertCSS(TRANSPARENT_PAGE);
  return win;
}
