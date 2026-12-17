import { beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { checkManifest, type CustomEventEntry } from '../../scripts/check-manifest';

const root = resolve(import.meta.dir, '../..');
const customEvents: CustomEventEntry[] = [{ name: 'glass-manifest-test-signal', tag: 'glass-manifest-test' }];

// Loose view of the manifest, enough for the assertions.
type Item = { name?: string; kind?: string; description?: string; glassKind?: string; inheritedFrom?: unknown; static?: boolean; privacy?: string };
type Decl = {
  name: string;
  description?: string;
  kind: string;
  customElement?: boolean;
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
  // The analyzer run takes about 5 s locally, so Bun's default 5 s hook timeout fails on a slow runner.
}, 60_000);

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

test('an event with a dynamic name is a rule violation, not a crash', () => {
  const m = analyze(['tests/manifest/register-fixtures/dynamic-event.ts', 'packages/core/src/glass-element.ts']);
  const events = m.modules.flatMap((x) => x.declarations ?? []).find((d) => d.name === 'GlassDynamicEvent')?.events ?? [];
  expect(events.some((e) => !e.name)).toBe(true); // the analyzer reports an event with no name
  expect(checkManifest(m, { customEvents: [] }).map((v) => v.rule)).toContain('manifest/event-no-name');
});

test('the form-associated mixin is checked and its native events are in the manifest', () => {
  const m = analyze(['packages/core/src/mixins/form-associated.ts', 'packages/core/src/glass-element.ts']);
  const mixin = m.modules.flatMap((x) => x.declarations ?? []).find((d) => d.name === 'FormAssociatedMixin')!;
  expect(mixin.kind).toBe('mixin');
  const events = (mixin.events ?? []).map((e) => `${e.name}:${e.glassKind}`).sort();
  expect(events).toEqual(['change:native', 'input:native', 'invalid:native']);
  expect(checkManifest(m, { customEvents: [] })).toEqual([]);
});

test('a typed mixin @fires keeps its name and kind, and needs a list entry', () => {
  const m = analyze(['tests/manifest/register-fixtures/mixin-typed-fires.ts', 'packages/core/src/glass-element.ts']);
  const mixin = m.modules.flatMap((x) => x.declarations ?? []).find((d) => d.name === 'BarMixin')!;
  expect(mixin.events?.map((e) => `${e.name}:${e.glassKind}`)).toEqual(['glass-bar:custom']);
  expect(checkManifest(m, { customEvents: [] }).map((v) => v.rule)).toEqual(['manifest/event-not-listed']);
  const listed = [{ name: 'glass-bar' }];
  expect(checkManifest(m, { customEvents: listed })).toEqual([]);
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
    // Internal members (`@state()` and a leading `_`) are not in the manifest.
    expect(names(element.members)).not.toContain('pending');
    expect(names(element.members)).not.toContain('_cache');
    expect(names(element.members)).not.toContain('_refresh');
    // A member keyed by a symbol is not API either: wrappers would turn it into a prop.
    expect((element.members ?? []).filter((m) => m.name?.startsWith('['))).toEqual([]);
    expect(names(element.attributes)).not.toContain('pending');
    expect(names(element.slots)).toEqual(['', 'icon']);
    expect(names(element.cssParts)).toEqual(['base', 'label']);
    // Own property plus the layout properties documented on GlassElement (G17).
    expect(names(element.cssProperties)).toEqual(expect.arrayContaining(['--glass-manifest-test-gap']));
    expect(names(element.cssProperties)).toContain('--glass-size-class-horizontal');
    expect(names(element.cssProperties)).toContain('--glass-space-safe-area-top');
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

  test('a mixin is checked: undocumented member, custom event without reason or list entry', () => {
    const m = clone();
    m.modules.push({
      kind: 'javascript-module',
      path: 'src/mixins/foo.ts',
      declarations: [
        {
          kind: 'mixin',
          name: 'FooMixin',
          description: 'A mixin.',
          members: [{ kind: 'field', name: 'bar' }],
          events: [{ name: 'glass-foo', glassKind: 'custom' }],
        },
      ],
    } as Manifest['modules'][number]);
    expect(rulesOf(m)).toEqual(['manifest/event-no-reason', 'manifest/event-not-listed', 'manifest/no-description']);
  });

  test('a member that comes from a class is documented once, not on every subclass', () => {
    const m = clone();
    // An inherited, undescribed member on the subclass is not reported again.
    el(m).members!.push({ name: 'inheritedThing', kind: 'field', inheritedFrom: { name: 'Base' } } as Item & { kind: string });
    expect(rulesOf(m)).toEqual([]);
  });

  test('the tag must match the static tagName and the folder convention', () => {
    const typo = clone();
    el(typo).tagName = 'glass-manifest-tst';
    const typoList = [{ name: 'glass-manifest-test-signal', tag: 'glass-manifest-tst' }];
    expect(rulesOf(typo, typoList)).toEqual(['manifest/tag-mismatch']);
    const missing = clone();
    delete el(missing).tagName;
    expect(rulesOf(missing)).toEqual(['manifest/tag-missing']);

    const folder = clone();
    folder.modules.push({
      kind: 'javascript-module',
      path: 'src/components/foo/foo.ts',
      declarations: [
        { kind: 'class', name: 'GlassFoo', description: 'Foo.', customElement: true, tagName: 'glass-fooo', superclass: { name: 'GlassElement' } },
      ],
    } as Manifest['modules'][number]);
    expect(rulesOf(folder)).toEqual(['manifest/tag-mismatch']);
  });

  test('an event name with braces or spaces fails', () => {
    const m = clone();
    el(m).events!.push({ name: '{CustomEvent}', description: 'x', glassKind: 'native' });
    expect(rulesOf(m)).toEqual(['manifest/event-name']);
  });

  test('an internal member (leading _) in the manifest fails', () => {
    const m = clone();
    el(m).members!.push({ name: '_cache', kind: 'field', description: 'x' } as Item & { kind: string });
    expect(rulesOf(m)).toEqual(['manifest/internal-member']);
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
