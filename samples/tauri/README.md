# Tauri sample

Sets a native window material with `setWindowMaterial`. See `../README.md`.

- The window is `transparent` and `macOSPrivateApi` is on, which macOS needs for a transparent window.
- Fallback: `setWindowMaterial` resolves to `{ applied: true }` or `{ applied: false, reason }`. `applied: true` only means the call did not fail; the helper cannot see that Mica is ignored on Windows 10 or that Linux has no material. The page is opaque (`Canvas`) by default, and `material.ts` makes it transparent only when `applied` is true on macOS or Windows. An app that must support Windows 10 should check the Windows build too.
- The capability allows `core:window:allow-set-effects`. Clearing effects also goes through `set_effects`, so it needs no extra permission.
- Icons are generated from `src-tauri/app-icon.svg` by `bun run icons`. `dev` and `build` run it first. The generated `src-tauri/icons` folder is git-ignored.
