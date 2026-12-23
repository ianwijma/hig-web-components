// A list does not import the form row (S14-u): an app that uses lists and no form rows must not ship the form row, and the form
// row reaches the list only through the row base (D: Q24, G1-b).
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

async function bundle(fixture: string): Promise<string> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL(fixture, import.meta.url)), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return result.output
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
}

test('importing the list and the list row ships no form row code', async () => {
  const code = await bundle('./tree-shake-list.ts');
  expect(code).toContain('glass-list');
  expect(code).not.toContain('glass-form-row');
  expect(code).not.toContain('glass-form-row-');
  expect(code).not.toContain('aria-describedby');
  expect(code).not.toContain('aria-invalid');
});

test('importing the form row ships its code and not the list', async () => {
  const code = await bundle('./tree-shake-form-row.ts');
  expect(code).toContain('glass-form-row');
  expect(code).toContain('aria-describedby');
  expect(code).not.toContain('aria-multiselectable');
});
