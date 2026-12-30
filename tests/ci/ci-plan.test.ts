// scripts/ci-plan.ts: which browser tests a change needs, and how they are spread over jobs (decision G21-c).
import { describe, expect, test } from 'bun:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MAX_SECOND_CHANCES } from '../../scripts/ci/run-bun';
import { type Change, type Repo, select, storyPrefix, testFiles } from '../../scripts/ci/select';
import { BROWSERS, MAX_SLICES, plan, type Scope } from '../../scripts/ci/slices';
import { storyRules } from '../visual/support/story-rules';

const core = 'packages/core/src';
const story = (title: string, use: string): string => `import '${use}';\nexport default { title: '${title}' };`;
const fixtureTest = (name: string): string => `const entry = new URL('./${name}-fixture.ts', import.meta.url);`;

/** A small package: a badge, and a card that uses the shared `surface`. */
const base: Record<string, string> = {
  'package.json': JSON.stringify({ scripts: { build: 'vite build', 'test:browser': 'bun test tests/components tests/tokens tests/wrappers', 'test:unit': 'bun test tests/unit' } }),
  '.storybook/preview.ts': `import '../${core}/tokens/metrics';`,
  [`${core}/index.ts`]: `export { Badge } from './badge/badge';\nexport { Card } from './card/card';\nexport type { Size } from './surface';`,
  [`${core}/surface.ts`]: 'export type Size = 1;\nexport const surface = 1;',
  [`${core}/tokens/metrics.ts`]: 'export const metrics = {};',
  [`${core}/tokens/metrics.stories.ts`]: story('Foundations/Tokens', './metrics'),
  [`${core}/badge/badge.ts`]: `import { metrics } from '../tokens/metrics';\nexport class Badge { size = metrics; }`,
  [`${core}/badge/badge.stories.ts`]: story('Components/Badge', './badge'),
  [`${core}/card/card.ts`]: `import { surface } from '../surface';\nexport class Card { at = surface; }`,
  [`${core}/card/card.stories.ts`]: story('Components/Card (extra)', './card'),
  'tests/components/badge.test.ts': fixtureTest('badge'),
  'tests/components/badge-fixture.ts': `import { Badge, type Size } from '../../${core}/index';\nnew Badge();`,
  'tests/components/card.test.ts': fixtureTest('card'),
  'tests/components/card-fixture.ts': `import { Card } from '../../${core}/index';\nnew Card();`,
  'tests/tokens/metrics.test.ts': `import '../../${core}/tokens/metrics';`,
  'tests/wrappers/react.test.ts': '',
  'tests/visual/support/story-rules.ts': `'none';`,
  'tests/visual/__screenshots__/stories.spec.ts/components-badge--default--ios-light-css-chromium.png': '',
  'tests/visual/__screenshots__/stories.spec.ts/components-card-extra--default--ios-light-css-chromium.png': '',
};

/** What a change needs, in short names: `badge badge*` is the test and the stories of the badge. */
function needs(edits: Record<string, string | undefined>, options: { onlyAdds?: boolean } = {}): string {
  const now = { ...base, ...edits };
  const files = Object.keys(now).filter((file) => now[file] !== undefined);
  const repo: Repo = { files, read: (file) => now[file]!, readBase: (file) => base[file] };
  const changes: Change[] = Object.keys(edits).map((file) => ({ file, onlyAdds: options.onlyAdds ?? false }));
  // In these tests the rules file is only the id of the one story that has a rule.
  const result = select(repo, changes, (code) => (id) => code === `'${id}';`);
  if (result.everything) return `everything: ${result.everything}`;
  const short = (list: readonly string[], end: string): string[] => list.map((file) => file.split('/').at(-1)!.replace(/\.(test|stories)\.ts$/, end)).sort();
  return [...short(result.tests, ''), ...short(result.stories, '*'), ...(result.playwright && result.stories.length === 0 ? ['specs'] : [])].join(' ');
}

describe('select', () => {
  test('a component: its own tests and stories, and the generated wrappers', () => {
    expect(needs({ [`${core}/badge/badge.ts`]: 'export class Badge {}' })).toBe('badge react badge*');
  });

  test('a shared module: everything that uses it, also through the index and a fixture', () => {
    expect(needs({ [`${core}/surface.ts`]: 'export const surface = 2;' })).toBe('card react card*');
  });

  test('a story, a test or a fixture: only itself', () => {
    expect(needs({ [`${core}/badge/badge.stories.ts`]: story('Components/Badge', './badge') })).toBe('badge*');
    expect(needs({ 'tests/components/card-fixture.ts': `import { Card } from '../../${core}/index';` })).toBe('card');
  });

  test('a snapshot: its story', () => {
    expect(needs({ 'tests/visual/__screenshots__/stories.spec.ts/components-card-extra--default--ios-light-css-chromium.png': 'new' })).toBe('card*');
  });

  test('new lines in a list, like the tokens: only what shows the whole list', () => {
    expect(needs({ [`${core}/tokens/metrics.ts`]: 'more' }, { onlyAdds: true })).toBe('metrics react metrics*');
  });

  test('a changed line in the tokens: every story, because the preview uses them', () => {
    expect(needs({ [`${core}/tokens/metrics.ts`]: 'export const metrics = { a: 1 };' })).toBe('badge metrics react badge* card* metrics*');
  });

  test('the index: only who imports a name that now comes from another module', () => {
    const index = base[`${core}/index.ts`]!;
    expect(needs({ [`${core}/index.ts`]: `${index}\nexport { surface } from './surface';` })).toBe('react');
    expect(needs({ [`${core}/index.ts`]: index.replace('./badge/badge', './surface') })).toBe('badge react');
  });

  test('a rule of one story: that story', () => {
    expect(needs({ 'tests/visual/support/story-rules.ts': `'components-badge--default';` })).toBe('badge*');
  });

  test('package.json: a test that was added to a list, or everything', () => {
    const { scripts } = JSON.parse(base['package.json']!) as { scripts: Record<string, string> };
    const added = { scripts: { ...scripts, 'test:browser': `${scripts['test:browser']} tests/more.test.ts` } };
    expect(needs({ 'package.json': JSON.stringify(added), 'tests/more.test.ts': '' })).toBe('more');
    expect(needs({ 'package.json': JSON.stringify({ scripts: { ...scripts, 'test:browser': 'bun test --bail tests/components' } }) })).toStartWith('everything');
    expect(needs({ 'package.json': JSON.stringify({ scripts, dependencies: { lit: '4' } }) })).toStartWith('everything');
  });

  test('documents and unit tests: nothing', () => {
    expect(needs({ 'docs/decisions.md': 'x', 'README.md': 'x', 'tests/unit/a.test.ts': '' })).toBe('');
  });

  test('the wrapper generator: only the wrappers. A small spec: only Playwright', () => {
    expect(needs({ 'scripts/wrappers/react.ts': '' })).toBe('react');
    expect(needs({ 'tests/visual/menu.spec.ts': '' })).toBe('specs');
  });

  test('the Playwright helpers and the Storybook setup: every story', () => {
    expect(needs({ 'tests/visual/keyboard.spec.ts': '' })).toBe('badge* card* metrics*');
    expect(needs({ '.storybook/main.ts': '' })).toBe('badge* card* metrics*');
  });

  test('anything it does not know: everything', () => {
    for (const file of ['bun.lock', '.github/workflows/ci.yml', 'scripts/ci/select.ts', 'build/plugin.ts', 'packages/core/package.json', `${core}/data.json`]) {
      expect(needs({ [file]: 'x' }), file).toStartWith('everything');
    }
  });

  test('a removed component: nothing more than what changed with it', () => {
    expect(needs({ [`${core}/card/card.stories.ts`]: undefined })).toBe('');
  });
});

describe('run-bun: a second chance for a failed file', () => {
  /** Runs a small test file, or the same one a few times, through the script, with bun itself as the runner. */
  const run = (code: string, count = 1): { status: number | null; out: string; runs: number } => {
    const folder = mkdtempSync(join(tmpdir(), 'run-bun-'));
    try {
      const files = Array.from({ length: count }, (_, index) => (index === 0 ? 'sample.test.ts' : `sample-${index}.test.ts`));
      for (const file of files) writeFileSync(join(folder, file), `import { beforeAll, expect, test } from 'bun:test';\nimport { existsSync, writeFileSync } from 'node:fs';\n${code}`);
      const script = resolve(import.meta.dir, '../../scripts/ci/run-bun.ts');
      const { status, stdout, stderr } = spawnSync(process.execPath, [script, 'webkit', process.execPath, 'test', '--', ...files], { cwd: folder, encoding: 'utf8' });
      const out = stdout + stderr;
      return { status, out, runs: out.match(/^Ran /gm)?.length ?? 0 };
    } finally {
      rmSync(folder, { recursive: true });
    }
  };

  test('all tests pass: one run', () => {
    expect(run(`test('a', () => expect(process.env.BROWSER).toBe('webkit'));`)).toMatchObject({ status: 0, runs: 1 });
  });

  test('a flaky test passes the second time, with a warning', () => {
    const result = run(`test('is "flaky" & odd', () => { const again = existsSync('seen'); writeFileSync('seen', ''); expect(again).toBe(true); });`);
    expect(result).toMatchObject({ status: 0, runs: 2 });
    expect(result.out).toContain('::warning file=sample.test.ts,title=Flaky in webkit::is "flaky" & odd');
  });

  test('a real failure and a broken set-up fail again', () => {
    expect(run(`test('a', () => expect(1).toBe(2));`)).toMatchObject({ status: 1, runs: 2 });
    expect(run(`beforeAll(() => { throw new Error('x'); });\ntest('a', () => {});`)).toMatchObject({ status: 1, runs: 2 });
  });

  test('many failed files are no accident: no second chance', () => {
    expect(run(`test('a', () => expect(1).toBe(2));`, MAX_SECOND_CHANCES + 1)).toMatchObject({ status: 1, runs: 1 });
  });

  test('without a failed test in the report there is no second chance', () => {
    expect(run(`process.exit(3);`).status).toBe(1);
  });
});

describe('the real repository', () => {
  const root = resolve(import.meta.dir, '../..');
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).trim().split('\n');
  const read = (file: string): string => readFileSync(resolve(root, file), 'utf8');
  const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  const tests = testFiles(scripts['test:browser']!, files);
  const engines = new Set(testFiles(scripts['test:browser:engines']!, files));
  const stories = files.filter((file) => file.endsWith('.stories.ts'));
  const slicesFor = (scope: Scope, selection: { tests: string[]; stories: string[]; everything?: string }) =>
    plan({ scope, selection: { ...selection, playwright: selection.stories.length > 0 }, files, read, timings: {}, engines, runner: 'bun test' });

  test.each(['pr', 'full'] as const)('%s: every test runs once in each browser it is for, and every Playwright shard once', (scope) => {
    const slices = slicesFor(scope, { tests, stories, everything: 'test' });
    expect(slices.length).toBeLessThanOrEqual(MAX_SLICES);
    for (const browser of BROWSERS) {
      const run = slices.flatMap((slice) => slice.command.split('\n')).filter((line) => line.startsWith(`bun scripts/ci/run-bun.ts ${browser} `));
      const ran = run.flatMap((line) => line.split(' ').filter((word) => word.startsWith('tests/')));
      expect(ran.sort()).toEqual(tests.filter((file) => browser === 'chromium' || engines.has(file)).sort());
      const shards = slices.filter((slice) => slice.command.includes(`--project=${browser}`)).map((slice) => slice.command.match(/--shard=(\S+)/)![1]!);
      const count = Number(shards[0]!.split('/')[1]);
      expect(shards).toEqual(Array.from({ length: count }, (_, index) => `${index + 1}/${count}`));
    }
  });

  test('one component needs two jobs, documents need none', () => {
    const badge = { tests: ['tests/components/badge.test.ts'], stories: [`${core}/components/badge/badge.stories.ts`] };
    expect(slicesFor('pr', badge).map((slice) => slice.name)).toEqual(['bun 1/1', 'visual 1/1']);
    expect(slicesFor('pr', { tests: [], stories: [] })).toEqual([]);
  });

  test('every snapshot belongs to the title of a story file', () => {
    const prefixes = new Set(stories.map((file) => storyPrefix(file, read(file))));
    expect(prefixes.size).toBe(stories.length);
    const orphans = files.flatMap((file) => /stories\.spec\.ts\/(.+)--[^/]+?--(?:ios|macos)-(?:light|dark)-/.exec(file)?.[1] ?? []).filter((prefix) => !prefixes.has(prefix));
    expect([...new Set(orphans)]).toEqual([]);
  });

  test('story-rules.ts imports nothing, so CI can load an older version of it', () => {
    expect(read('tests/visual/support/story-rules.ts')).not.toMatch(/^import /m);
    expect(storyRules('components-badge--default')).toEqual({ svg: true, webgl: [], popoverSurfaces: false, toolbar: false, toolbarOpen: false, overlay: false });
  });
});
