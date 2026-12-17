// Generator discovery of scripts/wrappers/build.ts (G25): a module without a `generator` export is a helper
// shared by generators (G26 Vue) and is skipped; a malformed `generator` is an error.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverGenerators } from '../../scripts/wrappers/build';

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hig-wrappers-build-'));
  mkdirSync(dir, { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const write = (name: string, source: string) => writeFileSync(join(dir, name), source);

test('a helper without a generator export is skipped, a good generator is found', async () => {
  write('helpers.ts', 'export const shared = 1;\n');
  write('zeta.ts', "export const generator = { name: 'zeta', generate: () => [] };\n");
  write('alpha.ts', "export const generator = { name: 'alpha', generate: () => [] };\n");
  write('types.d.ts', 'export {};\n');
  const found = await discoverGenerators(dir);
  expect(found.map((g) => g.name)).toEqual(['alpha', 'zeta']);
});

test('a malformed generator export throws, and names the file', async () => {
  write('good.ts', "export const generator = { name: 'good', generate: () => [] };\n");
  write('bad.ts', "export const generator = { name: 'bad' };\n");
  await expect(discoverGenerators(dir)).rejects.toThrow(/bad\.ts must export `generator/);
});

test('a generator export that is not an object throws too', async () => {
  write('nothing.ts', 'export const generator = undefined;\n');
  await expect(discoverGenerators(dir)).rejects.toThrow(/nothing\.ts must export `generator/);
});
