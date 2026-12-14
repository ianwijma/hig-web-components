import { beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { checkManifest, type CustomEventEntry } from '../../scripts/check-manifest';

const root = resolve(import.meta.dir, '../..');
const customEvents: CustomEventEntry[] = [{ name: 'glass-manifest-test-signal', tag: 'glass-manifest-test' }];

// Loose view of the manifest, enough for the assertions.
type Item = { name: string; description?: string; glassKind?: string; inheritedFrom?: unknown; static?: boolean; privacy?: string };
type Decl = {
  name: string;
  description?: string;
  kind: string;
  tagName?: string;
  superclass?: { name: string };
  attributes?: Item[];
  members?: Item[];
  events?: Item[];
  slots?: Item[];
  cssParts?: Item[];
  cssProperties?: Item[];
  cssStates?: Item[];
};
type Manifest = { modules: Array<{ kind?: string; path: string; declarations?: Decl[]; exports?: Array<{ kind: string }> }> };

let manifest: Manifest;
let element: Decl;

/** The real analyzer command with the production options (scripts/cem/config.mjs), on the given files. */
function analyze(globs: string[]): Manifest {
  const out = mkdtempSync(join(tmpdir(), 'cem-'));
  const run = Bun.spawnSync([join(root, 'node_modules/.bin/cem'), 'analyze', '--config', 'tests/manifest/cem.config.mjs'], {
    cwd: root,
    env: { ...process.env, CEM_GLOBS: globs.join(','), CEM_OUT: relative(root, out) }, // the analyzer joins it to the cwd
  });
  expect(run.exitCode).toBe(0);
  return JSON.parse(readFileSync(join(out, 'custom-elements.json'), 'utf8'));
}

beforeAll(() => {
  manifest = analyze(['tests/manifest/fixtures/*.ts', 'packages/core/src/glass-element.ts']);
  element = manifest.modules.flatMap((m) => m.declarations ?? []).find((d) => d.name === 'GlassManifestTest')!;
});

test('the package and the tests use the same analyzer options', async () => {
  const core = (await import('../../packages/core/custom-elements-manifest.config.mjs')).default as Record<string, unknown>;
  const tests = (await import('./cem.config.mjs')).default as Record<string, unknown>;
  expect(core.litelement).toBe(true);
  for (const key of ['litelement', 'packagejson']) expect(core[key]).toEqual(tests[key]);
  expect((core.plugins as Array<{ name: string }>).map((p) => p.name)).toEqual(
    (tests.plugins as Array<{ name: string }>).map((p) => p.name),
  );
});

test('a module that registers on import fails the check, even with a dynamic name', () => {
  const m = analyze(['tests/manifest/register-fixtures/*.ts', 'packages/core/src/glass-element.ts']);
  const rules = checkManifest(m, { customEvents: [] }).map((v) => v.rule);
  expect(rules).toContain('manifest/registers-on-import');
  // The helper `define()` registers nothing on import, so it must not be reported.
  const clean = analyze(['packages/core/src/define.ts', 'packages/core/src/glass-element.ts']);
  expect(checkManifest(clean, { customEvents: [] }).map((v) => v.rule)).not.toContain('manifest/registers-on-import');
});

const names = (items?: Item[]) => (items ?? []).map((i) => i.name).sort();

describe('manifest of the test element', () => {
  test('lists every public API', () => {
    expect(element.tagName).toBe('glass-manifest-test');
    expect(element.superclass?.name).toBe('GlassElement'); // base class
    expect(names(element.attributes)).toEqual(expect.arrayContaining(['active', 'label', 'max-count']));
    expect(names(element.attributes)).not.toContain('items'); // property only
    const own = (element.members ?? []).filter((m) => !m.inheritedFrom && !m.static);
    expect(names(own)).toEqual(['active', 'items', 'label', 'maxCount', 'reset']);
    expect(names(element.slots)).toEqual(['', 'icon']);
    expect(names(element.cssParts)).toEqual(['base', 'label']);
    expect(names(element.cssProperties)).toEqual(['--glass-manifest-test-gap']);
    expect(names(element.cssStates)).toEqual(expect.arrayContaining(['busy']));
  });

  test('descriptions come through', () => {
    expect(element.slots?.find((s) => s.name === 'icon')?.description).toBe('An icon before the content.');
    expect(element.cssStates?.find((s) => s.name === 'busy')?.description).toBe('Set while the element is busy.');
    expect(element.attributes?.find((a) => a.name === 'max-count')?.description).toBe('Highest count shown.');
  });

  test('native and custom events are distinguishable', () => {
    const own = (element.events ?? []).filter((e) => !e.inheritedFrom);
    const change = own.find((e) => e.name === 'change');
    const custom = own.find((e) => e.name === 'glass-manifest-test-signal');
    expect(change?.glassKind).toBe('native');
    expect(custom?.glassKind).toBe('custom');
    expect(custom?.description).toBe('No native event reports a signal.'); // the reason (G1-c)
  });

  test('passes the manifest check', () => {
    expect(checkManifest(manifest, { customEvents })).toEqual([]);
  });

  test('importing registers nothing (no custom-element-definition export)', () => {
    const kinds = manifest.modules.flatMap((m) => m.exports ?? []).map((e) => e.kind);
    expect(kinds).not.toContain('custom-element-definition');
  });
});

describe('checkManifest rules', () => {
  const clone = (): Manifest => structuredClone(manifest);
  const rulesOf = (m: Manifest, list = customEvents) =>
    checkManifest(m, { customEvents: list }).map((v) => v.rule).sort();
  const el = (m: Manifest) => m.modules.flatMap((x) => x.declarations ?? []).find((d) => d.name === 'GlassManifestTest')!;

  test('a custom event without a reason fails', () => {
    const m = clone();
    delete el(m).events!.find((e) => e.name === 'glass-manifest-test-signal')!.description;
    expect(rulesOf(m)).toEqual(['manifest/event-no-reason']);
  });

  test('a wrong or missing event kind fails', () => {
    const m = clone();
    el(m).events!.find((e) => e.name === 'change')!.glassKind = 'custom';
    delete el(m).events!.find((e) => e.name === 'glass-manifest-test-signal')!.glassKind;
    expect(rulesOf(m)).toEqual(['manifest/event-kind', 'manifest/event-kind']);
  });

  test('a custom event missing from, or stale in, custom-events.json fails', () => {
    expect(rulesOf(clone(), [])).toEqual(['manifest/event-not-listed']);
    const stale = [...customEvents, { name: 'glass-gone', tag: 'glass-manifest-test' }];
    expect(rulesOf(clone(), stale)).toEqual(['manifest/event-list-stale']);
  });

  test('missing docs fail', () => {
    const m = clone();
    delete el(m).slots![1]!.description;
    delete el(m).members!.find((x) => x.name === 'reset')!.description;
    delete el(m).description;
    expect(rulesOf(m)).toEqual(['manifest/no-description', 'manifest/no-description', 'manifest/no-description']);
  });

  test('a missing base class fails', () => {
    const m = clone();
    delete el(m).superclass;
    expect(rulesOf(m)).toEqual(['manifest/no-base-class']);
  });

  test('a module that registers on import fails', () => {
    const m = clone();
    const definition = { kind: 'custom-element-definition', name: 'glass-x', declaration: { name: 'X', module: 'x.js' } };
    m.modules[0]!.exports = [definition];
    expect(rulesOf(m)).toContain('manifest/registers-on-import');
  });

  test('an empty manifest fails', () => {
    const empty = { schemaVersion: '1.0.0', modules: [] };
    expect(rulesOf(empty as Manifest, [])).toEqual(['manifest/empty']);
  });

  test('a plain helper class needs no base class', () => {
    const m = clone();
    m.modules.push({
      kind: 'javascript-module',
      path: 'src/helper.ts',
      declarations: [{ kind: 'class', name: 'Helper', description: 'A helper.' }],
    });
    expect(rulesOf(m)).toEqual([]);
  });

  test('a schema violation fails', () => {
    const m = clone() as unknown as { modules: unknown };
    m.modules = 'nope';
    expect(rulesOf(m as Manifest)).toEqual(['manifest/schema']);
  });
});
