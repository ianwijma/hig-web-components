// Plans the browser tests of a CI run: which tests, and over how many jobs. See docs/conventions.md section 17.
// Usage: bun scripts/ci-plan.ts <pr | full> [base commit]. Without a base it plans everything.
// Prints the plan. In CI it also writes `slices` (the job matrix) and `scope` (`none` when no test is needed) to the outputs of
// the step, and the plan to the summary of the run.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { type Change, type Selection, select, testFiles } from './ci/select';
import { plan, type Scope } from './ci/slices';

const [scope, base] = process.argv.slice(2);
if (scope !== 'pr' && scope !== 'full') throw new Error('Usage: bun scripts/ci-plan.ts <pr | full> [base commit]');

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const read = (file: string): string => readFileSync(file, 'utf8');
const files = git('ls-files').trim().split('\n');
const readBase = (file: string): string | undefined => {
  try {
    return git('show', `${base}:${file}`);
  } catch {
    return undefined; // a new file
  }
};
/** `story-rules.ts` imports nothing, so any version of it runs by itself. */
const loadRules = (code: string): ((id: string) => unknown) => {
  const script = new Bun.Transpiler({ loader: 'ts', target: 'bun' }).transformSync(code).replace(/^export /gm, '');
  return new Function(`${script}\nreturn storyRules;`)() as (id: string) => unknown;
};
const changes = (): Change[] =>
  git('diff', '--numstat', '--no-renames', base!, 'HEAD')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [, removed, file] = line.split('\t') as [string, string, string];
      return { file, onlyAdds: removed === '0' };
    });

const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
const selection: Selection = select({ files, read, readBase }, base ? changes() : [], loadRules);
const slices = plan({
  scope: scope as Scope,
  selection,
  files,
  read,
  timings: (JSON.parse(read('tests/browser-timings.json')) as { files: Record<string, number> }).files,
  engines: new Set(testFiles(scripts['test:browser:engines']!, files)),
  runner: scripts['test:browser']!.slice(0, scripts['test:browser']!.indexOf(' tests/')),
});

const total = { tests: testFiles(scripts['test:browser']!, files).length, stories: files.filter((file) => file.endsWith('.stories.ts')).length };
const summary = [
  `## Browser tests: ${slices.length} jobs`,
  '',
  selection.everything ? `Everything runs: ${selection.everything}.` : 'Only what this change can affect. The nightly run tests the rest.',
  '',
  '| | Runs | Of |',
  '|---|---|---|',
  `| Browser test files | ${selection.tests.length} | ${total.tests} |`,
  `| Story files | ${selection.stories.length} | ${total.stories} |`,
  '',
  '| Job | Expected minutes |',
  '|---|---|',
  ...slices.map((slice) => `| ${slice.name} | ${slice.minutes} |`),
  '',
].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `scope=${slices.length > 0 ? scope : 'none'}\nslices=${JSON.stringify(slices)}\n`);
