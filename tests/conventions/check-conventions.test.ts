import { describe, expect, test } from 'bun:test';
import { join, resolve } from 'node:path';
import { checkConventions } from '../../scripts/conventions/check';

const fixtures = join(import.meta.dir, 'fixtures');
const rulesFor = (name: string) =>
  checkConventions(join(fixtures, name))
    .map((v) => v.rule)
    .sort();

describe('checkConventions', () => {
  test('valid fixture has no violations', () => {
    expect(checkConventions(join(fixtures, 'valid'))).toEqual([]);
  });

  test('the real packages/core passes', () => {
    expect(checkConventions(resolve(import.meta.dir, '../../packages/core'))).toEqual([]);
  });

  const cases: Array<[string, string[]]> = [
    ['layout-loose-file', ['layout/loose-file']],
    ['layout-folder-name', ['layout/folder-name']],
    ['layout-nested-folder', ['layout/nested-folder']],
    ['layout-missing-main', ['layout/missing-main']],
    ['layout-unexpected-file', ['layout/unexpected-file']],
    ['tag-prefix', ['side-effects/top-level', 'tag/prefix']],
    ['tag-missing', ['tag/missing']],
    ['tag-mismatch', ['tag/mismatch']],
    ['event-dynamic-name', ['event/dynamic-name', 'event/dynamic-name']],
    ['event-prefix', ['event/prefix', 'event/prefix']],
    ['event-undocumented', ['event/undocumented', 'event/undocumented']],
    ['side-effects-package-json', ['side-effects/package-json']],
    ['side-effects-top-level', ['side-effects/top-level', 'side-effects/top-level']],
    ['side-effects-decorator', ['side-effects/decorator']],
  ];

  for (const [fixture, expected] of cases) {
    test(`${fixture} reports ${expected[0]}`, () => {
      expect(rulesFor(fixture)).toEqual(expected);
    });
  }

  test('violation paths are relative to the package root', () => {
    const [violation] = checkConventions(join(fixtures, 'tag-mismatch'));
    expect(violation?.file).toBe('src/components/button/button.ts');
    expect(violation?.line).toBe(2);
  });
});
