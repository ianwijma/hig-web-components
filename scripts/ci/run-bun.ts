// Runs browser test files in CI, several side by side, and gives a file that failed one second chance by itself (decision G21-e).
// Usage: bun scripts/ci/run-bun.ts <chromium | webkit | firefox> <files side by side> <bun test ...> -- <test files>
// A test that fails again is a real failure. One that passes the second time is flaky: it does not fail the job, but the run shows a warning.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** With more failed files than this it is no accident, and a second run only costs time. */
export const MAX_SECOND_CHANCES = 5;

export interface Failure {
  readonly file: string;
  readonly test: string;
}

const text = (value: string): string => value.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[name]!);

/** The tests that failed, from the JUnit report of bun. */
export function failuresIn(report: string): Failure[] {
  return [...report.matchAll(/<testcase\b([^>]*[^/>])>\s*<failure\b/g)].map(([, attributes]) => {
    const get = (name: string): string => text(new RegExp(`\\b${name}="([^"]*)"`).exec(attributes!)?.[1] ?? '');
    return { file: get('file'), test: get('name') || '(before or after the tests)' };
  });
}

function main(): number {
  const [browser, parallel, ...rest] = process.argv.slice(2);
  const split = rest.indexOf('--');
  const [runner, files] = [rest.slice(0, split), rest.slice(split + 1)];
  const run = (list: readonly string[], options: readonly string[]): { ok: boolean; failures: Failure[] } => {
    const report = join(tmpdir(), `bun-${process.pid}.xml`);
    rmSync(report, { force: true });
    const [command, ...args] = [...runner, ...options, '--reporter=junit', `--reporter-outfile=${report}`, ...list];
    const { status } = spawnSync(command!, args, { stdio: 'inherit', env: { ...process.env, BROWSER: browser } });
    return { ok: status === 0, failures: existsSync(report) ? failuresIn(readFileSync(report, 'utf8')) : [] };
  };

  const first = run(files, [`--parallel=${parallel}`]);
  if (first.ok) return 0;
  const again = files.filter((file) => first.failures.some((failure) => failure.file === file));
  // Without a failed test in the report something else went wrong, like a crash.
  if (again.length === 0 || again.length > MAX_SECOND_CHANCES) return 1;
  console.log(`\nA second chance in ${browser}, one at a time: ${again.join(' ')}\n`);
  if (!run(again, []).ok) return 1;
  for (const { file, test } of first.failures) console.log(`::warning file=${file},title=Flaky in ${browser}::${test.replace(/[\r\n]+/g, ' ')}`);
  return 0;
}

if (import.meta.main) process.exit(main());
