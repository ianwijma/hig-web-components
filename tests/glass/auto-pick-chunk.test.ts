// The auto-pick helper is a separate chunk: the main bundle only holds the loader, so an app that never turns
// `autoPick` on downloads none of the bench or watchdog code (D: G11-a, Q24).
import { beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';

let chunks: Rollup.OutputChunk[];

beforeAll(async () => {
  const output = await build({
    configFile: fileURLToPath(new URL('../../packages/core/vite.config.ts', import.meta.url)),
    root: fileURLToPath(new URL('../../packages/core', import.meta.url)),
    logLevel: 'silent',
    build: { write: false, minify: false },
  });
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  chunks = result.output.filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk');
}, 120_000);

const CACHE_KEY = 'glass-auto-pick';
const WATCHDOG_MARKER = 'watchdog stepped down';

test('the build has chunks besides the two entries', () => {
  expect(chunks.length).toBeGreaterThan(2);
  expect(chunks.some((chunk) => chunk.isDynamicEntry)).toBe(true);
});

test('one chunk holds the helper and index.js does not', () => {
  const index = chunks.find((chunk) => chunk.fileName === 'index.js')!;
  const helpers = chunks.filter((chunk) => chunk.code.includes(CACHE_KEY) && chunk.code.includes(WATCHDOG_MARKER));
  expect(helpers.length).toBe(1);
  expect(helpers[0]).not.toBe(index);
  expect(index.code).not.toContain(CACHE_KEY);
  expect(index.code).not.toContain(WATCHDOG_MARKER);
  for (const chunk of chunks) {
    if (chunk !== helpers[0]) {
      expect(chunk.code).not.toContain(CACHE_KEY);
      expect(chunk.code).not.toContain(WATCHDOG_MARKER);
    }
  }
});

test('the helper shares the registry with the main bundle instead of copying it', () => {
  const helper = chunks.find((chunk) => chunk.code.includes(CACHE_KEY))!;
  const registry = chunks.filter((chunk) => /Object\.freeze\(\[\s*["']webgl["'],\s*["']svg["'],\s*["']css["']\s*\]/.test(chunk.code));
  expect(registry.length).toBe(1);
  expect(registry[0]).not.toBe(helper);
  expect(helper.code).not.toMatch(/function registerRenderer\(/);
  // It imports from the chunk that holds the registry.
  expect(helper.imports).toContain(registry[0]!.fileName);
});

test('the main bundle loads the helper with a dynamic import', () => {
  const index = chunks.find((chunk) => chunk.fileName === 'index.js')!;
  const helper = chunks.find((chunk) => chunk.code.includes(CACHE_KEY))!;
  // The loader may sit in a chunk the entries share; either way no chunk but the loader's names the helper.
  const loaders = chunks.filter((chunk) => chunk.dynamicImports.includes(helper.fileName));
  expect(loaders.length).toBe(1);
  expect(loaders[0]).not.toBe(helper);
  expect(index.imports.includes(loaders[0]!.fileName) || loaders[0] === index).toBe(true);
  expect(loaders[0]!.code).toMatch(new RegExp(`import\\(\\s*["']\\./${helper.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']\\s*\\)`));
});
