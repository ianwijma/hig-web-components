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
    ['dependencies-missing', ['dependencies/missing']],
    ['dependencies-listed', []],
    ['dependencies-getter', []],
    ['event-dynamic-name', ['event/dynamic-name', 'event/dynamic-name']],
    ['event-prefix', ['event/prefix', 'event/prefix']],
    [
      'event-undocumented',
      [
        'event-list/not-listed',
        'event-list/not-listed',
        'event/no-reason',
        'event/undocumented',
        'event/undocumented',
      ],
    ],
    ['event-no-reason', ['event/no-reason']],
    ['event-list-missing', ['event-list/missing']],
    ['event-list-invalid-json', ['event-list/missing']],
    ['event-list-bad-shape', ['event-list/missing', 'event-list/missing']],
    ['event-list-not-listed', ['event-list/not-listed']],
    ['event-list-no-reason', ['event-list/no-reason', 'event-list/no-reason']],
    ['event-list-unknown-tag', ['event-list/unknown-tag', 'event-list/unknown-tag']],
    ['event-list-no-fires', ['event-list/no-fires']],
    ['event-list-class-ok', []],
    ['event-list-class-missing', ['event-list/unknown-class', 'event-list/unknown-class']],
    ['event-list-class-has-tag', ['event-list/class-has-tag', 'event-list/not-listed']],
    ['event-list-class-no-fires', ['event-list/no-fires']],
    ['event-list-class-bad-shape', ['event-list/missing', 'event-list/missing']],
    ['side-effects-package-json', ['side-effects/package-json']],
    ['side-effects-top-level', ['side-effects/top-level', 'side-effects/top-level']],
    ['side-effects-decorator', ['side-effects/decorator']],
    [
      'event-standard',
      [
        'event-list/not-listed',
        'event-list/not-listed',
        'event/prefix',
        'event/prefix',
        'event/prefix',
        'event/prefix',
        'event/undocumented',
        'event/undocumented',
      ],
    ],
    [
      'event-subclass',
      [
        ...Array(3).fill('event-list/not-listed'),
        'event/dynamic-name',
        'event/prefix',
        'event/prefix',
        'event/undocumented',
        'event/undocumented',
        'event/undocumented',
      ],
    ],
    ['event-list-fires-only', ['event-list/not-listed']],
    ['event-list-wrong-tag', ['event-list/no-fires', 'event-list/not-listed']],
    [
      'event-classes',
      [
        'event-list/not-listed',
        'event-list/not-listed',
        'event/prefix',
        'event/prefix',
        'event/prefix',
        'event/undocumented',
        'event/undocumented',
        'event/unresolved',
        'event/unresolved',
      ],
    ],
    // `readonly motion = new MotionController(this)` is the case that broke `glass-surface`; private, static, reactive and other names pass.
    // `@state() accessor motion` is not the setting either, so it fails too.
    ['member-setting-name', Array(4).fill('member/setting-name')],
    ['side-effects-class-decorator', ['side-effects/decorator']],
    ['side-effects-globals', Array(5).fill('side-effects/top-level')],
    ['side-effects-load-time', Array(14).fill('side-effects/top-level')],
    [
      'side-effects-aliases',
      [
        ...Array(2).fill('side-effects/decorator'),
        ...Array(8).fill('tag/prefix'),
        ...Array(7).fill('side-effects/top-level'),
      ].sort(),
    ],
    [
      'hard-coded-length',
      [
        'no-hard-coded-values/declaration',
        'no-hard-coded-values/length',
        'no-hard-coded-values/length',
        'no-hard-coded-values/length',
      ],
    ],
    ['hard-coded-width', ['no-hard-coded-values/length', 'no-hard-coded-values/length']],
    ['hard-coded-colour', ['no-hard-coded-values/colour', 'no-hard-coded-values/colour']],
    ['hard-coded-allow-no-reason', ['no-hard-coded-values/allow-no-reason', 'no-hard-coded-values/length']],
  ];

  for (const [fixture, expected] of cases) {
    test(`${fixture} reports ${expected[0]}`, () => {
      expect(rulesFor(fixture)).toEqual(expected);
    });
  }

  test('hard-coded values are reported on the right lines', () => {
    const lines = checkConventions(join(fixtures, 'hard-coded-length')).map((v) => v.line);
    expect(lines).toEqual([5, 6, 7, 17]);
  });

  test('width tokens pass and 1px / 2px widths fail on the right lines', () => {
    const lines = checkConventions(join(fixtures, 'hard-coded-width')).map((v) => v.line);
    expect(lines).toEqual([9, 10]);
  });

  test('hard-coded bypasses (interpolated units, new units, aliases, unsafeCSS, svg, styleMap) are reported', () => {
    const found = checkConventions(join(fixtures, 'hard-coded-bypass'))
      .filter((v) => v.rule.startsWith('no-hard-coded-values/'))
      .map((v) => `${v.line}:${v.rule}`);
    const L = 'no-hard-coded-values/length';
    const C = 'no-hard-coded-values/colour';
    expect(found.sort()).toEqual(
      [
        `6:${L}`, `6:${L}`, `7:${L}`, `7:${L}`, `8:${C}`, `9:${L}`, `10:${L}`, `10:${C}`, `11:${L}`,
        `12:${L}`, `12:${C}`, `13:${L}`, `13:${C}`, `14:${L}`, `14:${L}`, `14:${L}`, `14:${C}`,
        // <style> in html, unsafeCSS(CONST), style assignments / setProperty / cssText
        `20:${L}`, `20:${C}`, `21:${L}`, `24:${L}`, `25:${L}`, `26:${L}`,
      ].sort(),
    );
  });

  test('physical properties fail, logical ones and escape comments pass', () => {
    const found = checkConventions(join(fixtures, 'physical-property'));
    expect(found.map((v) => v.rule)).toEqual(Array(15).fill('css/physical-property'));
    // 5-13 single properties. 37-41 background-position and four-value shorthands. 56 inline style attribute.
    expect(found.map((v) => v.line).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 37, 38, 39, 40, 41, 56]);
    expect(found[0]?.message).toContain('margin-inline-start');
    expect(found[3]?.message).toContain('border-end-start-radius');
    expect(found[4]?.message).toContain('inset-inline-start');
    expect(found[5]?.message).toContain('inset-block-start');
    expect(found[6]?.message).toContain('text-align: start');
  });

  test('percent values and id selectors are not hard-coded values', () => {
    const found = checkConventions(join(fixtures, 'hard-coded-ok')).filter((v) =>
      v.rule.startsWith('no-hard-coded-values/'),
    );
    expect(found).toEqual([]);
  });

  test('violation paths are relative to the package root', () => {
    const [violation] = checkConventions(join(fixtures, 'tag-mismatch'));
    expect(violation?.file).toBe('src/components/button/button.ts');
    expect(violation?.line).toBe(2);
  });
});
