# Samples

Two small apps that set a native window material with `setWindowMaterial` (G27).

| Sample | Shows |
| --- | --- |
| `electron/` | An Electron main process that opens a window with `sidebar` (macOS) and `mica` (Windows). |
| `tauri/` | A Tauri 2 app whose page applies the same material through the Tauri `Window`. |

Run by hand:

- Build the core package first: `bun run build:core`.
- Electron: `cd samples/electron && bun install && bun run start`. The root install never downloads the Electron binary; see `electron/README.md`.
- Tauri: `cd samples/tauri && bun install && bun run dev` (needs the Rust toolchain).

CI does not run them, because it has no native toolchain. CI only type-checks the samples
(`bun run typecheck`) and unit-tests `window.ts` and `material.ts` with mock windows
(`tests/native-window/`).
