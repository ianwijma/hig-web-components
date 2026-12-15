import { beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');

type Param = { name: string; description?: string };
type Decl = { name: string; kind: string; description?: string; parameters?: Param[] };
type Manifest = { modules: Array<{ path: string; declarations?: Decl[] }> };

let declarations: Decl[];

beforeAll(() => {
  const out = mkdtempSync(join(tmpdir(), 'cem-'));
  const run = Bun.spawnSync([join(root, 'node_modules/.bin/cem'), 'analyze', '--config', 'tests/manifest/cem.config.mjs'], {
    cwd: root,
    env: { ...process.env, CEM_GLOBS: 'packages/core/src/native-window/native-window.ts', CEM_OUT: relative(root, out) },
  });
  expect(run.exitCode).toBe(0);
  const manifest = JSON.parse(readFileSync(join(out, 'custom-elements.json'), 'utf8')) as Manifest;
  declarations = manifest.modules.flatMap((m) => m.declarations ?? []);
  // The analyzer run takes several seconds, so Bun's default hook timeout is too short on a slow runner.
}, 60_000);

test.each(['setWindowMaterial', 'clearWindowMaterial'])('%s is a documented function', (name) => {
  const fn = declarations.find((d) => d.name === name);
  expect(fn?.kind).toBe('function');
  expect(fn?.description?.trim()).toBeTruthy();
  expect(fn?.parameters?.length).toBeGreaterThan(0);
  for (const param of fn?.parameters ?? []) expect(param.description?.trim()).toBeTruthy();
});
