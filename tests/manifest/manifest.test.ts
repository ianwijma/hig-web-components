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
type Manifest = { modules: Array<{ path: string; declarations?: Decl[]; exports?: Array<{ kind: string }> }> };

let manifest: Manifest;
let element: Decl;

beforeAll(() => {
  // The real analyzer command, on the test element (not on packages/core).
  const out = mkdtempSync(join(tmpdir(), 'cem-'));
  const run = Bun.spawnSync([join(root, 'node_modules/.bin/cem'), 'analyze', '--config', 'tests/manifest/cem.config.mjs'], {
    cwd: root,
    env: { ...process.env, CEM_OUT: relative(root, out) }, // the analyzer joins it to the cwd
  });
  expect(run.exitCode).toBe(0);
  manifest = JSON.parse(readFileSync(join(out, 'custom-elements.json'), 'utf8'));
  element = manifest.modules.flatMap((m) => m.declarations ?? []).find((d) => d.name === 'GlassManifestTest')!;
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

  test('a schema violation fails', () => {
    const m = clone() as unknown as { modules: unknown };
    m.modules = 'nope';
    expect(rulesOf(m as Manifest)).toEqual(['manifest/schema']);
  });
});
