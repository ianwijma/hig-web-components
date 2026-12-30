// Spreads the selected tests over as few CI jobs as they need. Each job (a slice) runs several tests side by side.
import { type Selection, snapshots, storyPrefix } from './select';

export const BROWSERS = ['chromium', 'webkit', 'firefox'] as const;
type Browser = (typeof BROWSERS)[number];

/** `pr`: the snapshots in Chromium only (decision G21-b). `full`: everything in all three browsers. */
export type Scope = 'pr' | 'full';

export interface Slice {
  readonly name: string;
  readonly kind: 'bun' | 'playwright';
  /** What the job runs, a shell command. */
  readonly command: string;
  /** Expected minutes of testing, without the set-up of the job (about 2 minutes). */
  readonly minutes: number;
}

/** Test files side by side in one job. Measured on a GitHub runner (4 cores): a fourth makes it no faster (decision G21-c). */
export const PARALLEL = 3;
/** How much faster that is than one at a time. */
const SPEEDUP = 2;
/** Minutes of testing a job may get. Fewer minutes give a faster run, but more jobs. */
const TARGET = 20;
/** All projects of the owner share 20 jobs at a time, so a run never uses more than this many for its browser tests. */
export const MAX_SLICES = 15;
/** How long a file takes in a browser, compared with the time in tests/browser-timings.json (Chromium). */
const BUN_FACTOR: Record<Browser, number> = { chromium: 1, webkit: 1, firefox: 1.35 };
/** Seconds per Playwright test, with four of them side by side (playwright.config.ts). */
const PLAYWRIGHT_SECONDS: Record<Browser, number> = { chromium: 0.85, webkit: 1.15, firefox: 1.4 };
/** Per story: the keyboard run and two reduced motion runs. */
const RUNS_PER_STORY = 3;

export interface Input {
  readonly scope: Scope;
  readonly selection: Selection;
  readonly files: readonly string[];
  readonly read: (file: string) => string;
  /** Milliseconds per test file, one at a time in Chromium. */
  readonly timings: Readonly<Record<string, number>>;
  /** The test files of `test:browser:engines`, which also run in WebKit and Firefox. */
  readonly engines: ReadonlySet<string>;
  /** `test:browser` up to its first test file, for example `bun test --timeout 30000`. */
  readonly runner: string;
}

interface Work {
  readonly browser: Browser;
  readonly file: string;
  readonly minutes: number;
}

/** Longest first, each to the slice with the least work. */
function spread(work: readonly Work[], count: number): Work[][] {
  const slices = Array.from({ length: count }, () => ({ minutes: 0, work: [] as Work[] }));
  for (const item of [...work].sort((a, b) => b.minutes - a.minutes || a.file.localeCompare(b.file))) {
    const slice = slices.reduce((least, other) => (other.minutes < least.minutes ? other : least));
    slice.work.push(item);
    slice.minutes += item.minutes;
  }
  return slices.map((slice) => slice.work).filter((items) => items.length > 0);
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

function bunWork({ selection, timings, engines }: Input): Work[] {
  const known = Object.values(timings).sort((a, b) => a - b);
  const usual = known[known.length >> 1] ?? 20_000;
  return BROWSERS.flatMap((browser) =>
    selection.tests
      .filter((file) => browser === 'chromium' || engines.has(file))
      .map((file) => ({ browser, file, minutes: ((timings[file] ?? usual) * BUN_FACTOR[browser]) / 60_000 / SPEEDUP })),
  );
}

function bunSlices(input: Input, count: number, work: Work[]): Slice[] {
  return spread(work, count).map((items, index, all) => {
    const runs = BROWSERS.flatMap((browser) => {
      const files = items.filter((item) => item.browser === browser).map((item) => item.file);
      return files.length > 0 ? [`BROWSER=${browser} ${input.runner} --parallel=${PARALLEL} ${files.join(' ')}`] : [];
    });
    // Every browser runs, also after a failure in an earlier one.
    const command = ['failed=0', ...runs.map((run) => `${run} || failed=1`), 'exit $failed'].join('\n');
    return { name: `bun ${index + 1}/${all.length}`, kind: 'bun', command, minutes: Math.round(sum(items.map((item) => item.minutes))) };
  });
}

/** Minutes of Playwright per browser. */
function playwrightWork({ scope, selection, files, read }: Input): Record<Browser, number> {
  const prefixes = new Set(selection.stories.map((file) => storyPrefix(file, read(file))));
  const stories = [...snapshots(files)].filter(([id]) => prefixes.has(id.slice(0, id.lastIndexOf('--'))));
  const minutes = (browser: Browser): number => {
    const pictures = scope === 'full' || browser === 'chromium' ? sum(stories.map(([, count]) => count[browser] ?? 0)) : 0;
    return ((pictures + stories.length * RUNS_PER_STORY) * PLAYWRIGHT_SECONDS[browser]) / 60;
  };
  return { chromium: minutes('chromium'), webkit: minutes('webkit'), firefox: minutes('firefox') };
}

function playwrightSlices({ scope, selection }: Input, count: number, work: Record<Browser, number>): Slice[] {
  const some = selection.everything === undefined ? `STORY_FILES='${selection.stories.join(' ')}' ` : '';
  const run = (browsers: readonly Browser[], shard: number, shards: number): Slice => ({
    name: `visual ${browsers.length === BROWSERS.length ? '' : `${browsers.join(' ')} `}${shard}/${shards}`,
    kind: 'playwright',
    command: `VISUAL_SCOPE=${scope} ${some}bunx playwright test ${browsers.map((browser) => `--project=${browser}`).join(' ')} --shard=${shard}/${shards}`,
    minutes: Math.round(sum(browsers.map((browser) => work[browser])) / shards),
  });
  const group = (browsers: readonly Browser[], shards: number): Slice[] => Array.from({ length: shards }, (_, index) => run(browsers, index + 1, shards));
  if (count === 1) return group(BROWSERS, 1);
  // Chromium apart: its tests are shorter and there are more of them, and `--shard` splits by number.
  const chromium = Math.min(count - 1, Math.max(1, Math.round((count * work.chromium) / sum(Object.values(work)))));
  return [...group(['chromium'], chromium), ...group(['webkit', 'firefox'], count - chromium)];
}

export function plan(input: Input): Slice[] {
  const bun = bunWork(input);
  const visual = playwrightWork(input);
  const minutes = [sum(bun.map((item) => item.minutes)), sum(Object.values(visual))] as const;
  const wanted = minutes.map((value) => Math.ceil(value / TARGET));
  if (input.selection.playwright) wanted[1] = Math.max(1, wanted[1]!);
  let [forBun, forVisual] = wanted as [number, number];
  if (forBun + forVisual > MAX_SLICES) {
    forBun = Math.min(MAX_SLICES - 1, Math.max(1, Math.round((MAX_SLICES * minutes[0]) / (minutes[0] + minutes[1]))));
    forVisual = MAX_SLICES - forBun;
  }
  return [...(forBun > 0 ? bunSlices(input, forBun, bun) : []), ...(forVisual > 0 ? playwrightSlices(input, forVisual, visual) : [])];
}
