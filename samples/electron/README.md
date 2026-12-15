# Electron sample

Sets a native window material with `setWindowMaterial`. See `../README.md`.

- The window is created with a transparent `backgroundColor`. The page is opaque (`Canvas`) until the main process has applied a material, then `window.ts` injects CSS that makes it transparent.
- Fallback: `setWindowMaterial` resolves to `{ applied: true }` or `{ applied: false, reason }`. In the main process the helper reads `process.platform` and, on Windows, the build from `process.getSystemVersion()`. It reports `unsupported-platform` on Linux and on Windows before 11 22H2 (build 22621), and `window.ts` then keeps the opaque page.
- The root `bun install` does not download the Electron binary (it only needs the types, and CI sets `ELECTRON_SKIP_BINARY_DOWNLOAD=1`). To launch the sample, run `bun install` in this folder with `ELECTRON_SKIP_BINARY_DOWNLOAD` unset, or run `node node_modules/electron/install.js` once. Then `bun run start`.
