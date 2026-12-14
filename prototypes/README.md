# Prototypes

**Throwaway research code. This is not the library.** Nothing here is meant to ship, be imported or be kept in shape. The library will be built new (decision Q28 in [../docs/decisions.md](../docs/decisions.md)). Findings live in [../docs/hig/](../docs/hig/README.md).

## What is here

| Folder | What it is | Doc |
|---|---|---|
| `index.html` | Start page, links to all prototypes | |
| `springs/` | Spring playground: JS spring vs CSS `linear()`, sheet, push/pop, liquid dots | 02 |
| `glass-css/` | CSS glass lab (T0/T1 baseline) | 03 |
| `glass-svg-lens/` | SVG displacement lens, Chromium only | 03, 11 |
| `glass-webgl/` | WebGL glass: refraction, liquid merge, morph | 07 |
| `glass-switch/` | One set of components, three swappable glass renderers (CSS / SVG / WebGL). | 09 |
| `glass-text/` | Glass clock and text in all three methods | 09, 11 |
| `glass-bench/` | Benchmark page plus `analyze.py` | 12 |
| `candidates/` | Existing libraries side by side | 08 |
| `chart-spike/` | Four chart approaches on the same data (own `package.json`, needs `npm install`) | 14 |

`candidates/shots/` holds screenshots of **third-party demos**, taken 2026-12-13 on a 393x852 viewport. Kept for comparison only. They belong to their authors and are not part of this project's code or design.

## How to open

- Any static server. In this folder: `python3 -m http.server 8000`, then open `http://localhost:8000/`.
- Or open `index.html` (or any prototype's `index.html`) via `file://`. Classic scripts, no build step.
- `glass-bench` also runs from a hosted copy (see below). `glass-bench` loads `../glass-switch`, so keep the folders together.
- Flags worth knowing: `?renderer=css|svg|webgl` on `glass-switch` forces one renderer.

## Benchmark: export, upload, analyse

1. Open `glass-bench/` on the device. Run the ramp (and optionally Full app). Keep the screen on; the page requests a wake lock.
2. Results are exported as one JSON file, `glass-bench_<device>_<browser>_<yyyymmdd-hhmm>.json` (format `glass-bench`, ver 3; schema in the header of `bench.js`).
3. Get the file out:
   - **DOWNLOAD LAST RESULTS** (or SHARE FILE) works everywhere, including `file://`.
   - **SEND RESULTS** uploads to the artifacts server store (`window.pa.data`). Only available when the page is served from that hosted copy, not from `file://` or localhost. An upload is split into pieces of at most 48 KB with a checksum; the meta record is written last.
   - If neither works, copy the text box and paste it into a file.
4. Analyse (Python 3, stdlib only):

```
python3 -I glass-bench/analyze.py desktop=desktop.json android=android.json phone=phone.json
python3 -I glass-bench/analyze.py --json merged.json A=a.json B=b.json
```

   `--cells` prints every cell, `--json OUT` writes a merged summary. A cut-off paste is detected and the complete part is used. Read the ranking lines, not the one-line verdict (known issue 6 in doc 12).

Results so far: [../docs/hig/12-benchmark-results.md](../docs/hig/12-benchmark-results.md). Charts: `../docs/hig/img/`.

## Notes

- Fps from headless runs here are software rendering (SwiftShader) and say little about real GPUs. Use the device runs in doc 12.
