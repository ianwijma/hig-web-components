// An app that imports one locale helper must not ship the others, and an app that imports
// none must not ship any of the locale code (D: Q24, G1-b: no module-level side effects).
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

test('importing formatNumber ships the number code and not the other locale helpers', async () => {
  const code = await bundle('./tree-shake-number.ts');
  expect(code).toContain('Intl.NumberFormat');
  expect(code).not.toContain('Intl.ListFormat');
  expect(code).not.toContain('Intl.DateTimeFormat');
  expect(code).not.toContain('RTL_SCRIPTS');
  expect(code).not.toContain('SUNDAY_REGIONS');
});

test('importing getLocaleDirection ships the direction code and not the formatters', async () => {
  const code = await bundle('./tree-shake-direction.ts');
  expect(code).toContain('RTL_SCRIPTS');
  expect(code).not.toContain('Intl.NumberFormat');
  expect(code).not.toContain('SUNDAY_REGIONS');
});

test('importing other parts of the package ships no locale code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of ['Intl.', 'RTL_SCRIPTS', 'SUNDAY_REGIONS', 'getCanonicalLocales']) {
    expect(code).not.toContain(marker);
  }
});
