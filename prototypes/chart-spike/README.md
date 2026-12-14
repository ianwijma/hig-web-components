# Chart spike (G29)

Throwaway research code, not the library. Same data and two charts (7 bars, 30-point line) in four approaches, each a Lit element with a shadow root: D3 hybrid, TanStack Charts, Chart.js, Apache ECharts. Findings: [docs/hig/14-chart-libraries.md](../../docs/hig/14-chart-libraries.md) section 7.

```sh
cd prototypes/chart-spike
npm install
npm run dev        # http://localhost:5190/
npm run sizes      # per-approach built size
PW_PATH=<path to @playwright/test> npm run evidence   # needs the dev server; writes evidence/
```

Controls act on all four panels: Randomise data, Replay enter, Dark, Accent, Reduce Motion. `?dark=1&reduce=1` sets the start state.

Our spring solver, motion tokens and colour tokens are imported from `packages/core/src` (see `src/store.ts`, `src/base.ts`). Axis domains are fixed (bars 0 to 12k, line 40 to 100) so every approach draws the same scale.
