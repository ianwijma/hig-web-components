# Electron sample

Sets a native window material with `setWindowMaterial`. See `../README.md`.

- The window is created with a transparent `backgroundColor`. The page is opaque (`Canvas`) until the main process has applied a material, then `window.ts` injects CSS that makes it transparent.
- Fallback: `setWindowMaterial` resolves to `{ applied: true }` or `{ applied: false, reason }`. `applied: true` only means a native call ran without error; the helper cannot see that Mica is ignored on Windows 10 or that Linux has no material. So `window.ts` also checks the platform and keeps the opaque page on Linux. An app that must support Windows 10 should check the Windows build too.
- The root `bun install` does not download the Electron binary (it only needs the types, and CI sets `ELECTRON_SKIP_BINARY_DOWNLOAD=1`). To launch the sample, run `bun install` in this folder with `ELECTRON_SKIP_BINARY_DOWNLOAD` unset, or run `node node_modules/electron/install.js` once. Then `bun run start`.
