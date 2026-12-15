# Tauri sample

Sets a native window material with `setWindowMaterial`. See `../README.md`.

- The window is `transparent` and `macOSPrivateApi` is on, which macOS needs for a transparent window.
- Fallback: `setWindowMaterial` resolves to `{ applied: true }` or `{ applied: false, reason }`. The helper reads `navigator.userAgent` and reports `unsupported-platform` on Linux. It cannot tell Windows 10 from Windows 11 in a webview (both say `NT 10.0`), so on Windows 10 the result is still `applied: true` and Mica does not show. An app that must support Windows 10 checks the build itself. The page is opaque (`Canvas`) by default, and `material.ts` makes it transparent only when `applied` is true.
- The capability allows `core:window:allow-set-effects`. Clearing effects also goes through `set_effects`, so it needs no extra permission.
- Icons are generated from `src-tauri/app-icon.svg` by `bun run icons`. `dev` and `build` run it first. The generated `src-tauri/icons` folder is git-ignored.
