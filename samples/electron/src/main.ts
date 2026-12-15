import { app, BrowserWindow } from 'electron';
import { createSampleWindow } from './window.js';

void app.whenReady().then(() => createSampleWindow(BrowserWindow));

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
