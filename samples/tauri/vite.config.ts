import { defineConfig } from 'vite';

// Tauri expects a fixed port and does not need Vite to clear the screen.
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
});
