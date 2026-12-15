# Tauri sample

Sets a native window material with `setWindowMaterial`. See `../README.md`.

- The window is `transparent` and `macOSPrivateApi` is on, which macOS needs for a transparent window.
- The capability allows `core:window:allow-set-effects`. Clearing effects also goes through `set_effects`, so it needs no extra permission.
- Icons are generated from `src-tauri/app-icon.svg` by `bun run icons`. `dev` and `build` run it first. The generated `src-tauri/icons` folder is git-ignored.
