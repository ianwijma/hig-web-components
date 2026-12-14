// Not importing the Inter add-on ships zero font bytes; importing it ships them (D: Q14, Q24, G6).
import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

async function bundle(fixture: string): Promise<Rollup.OutputAsset[] & Rollup.OutputChunk[]> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      assetsInlineLimit: 0,
      lib: { entry: fileURLToPath(new URL(fixture, import.meta.url)), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return result.output as never;
}

/** Everything text that the build wrote: chunks as code, text assets as their source. */
function text(files: (Rollup.OutputAsset | Rollup.OutputChunk)[]): string {
  return files
    .map((file) => (file.type === 'chunk' ? file.code : typeof file.source === 'string' ? file.source : ''))
    .join('\n');
}

test('an app that imports every export and not the add-on has no font asset, @font-face or Inter', async () => {
  const files = await bundle('./all-exports-fixture.ts');
  expect(files.filter((file) => /\.(woff2?|ttf|otf)$/.test(file.fileName))).toEqual([]);
  const all = text(files);
  expect(all).not.toContain('@font-face');
  expect(all).not.toMatch(/\bInter\b/);
});

test('an app that imports the add-on gets the woff2 files and the font token', async () => {
  const files = await bundle('./with-inter-fixture.ts');
  const css = files
    .filter((file): file is Rollup.OutputAsset => file.type === 'asset' && file.fileName.endsWith('.css'))
    .map((file) => String(file.source))
    .join('\n');
  // Vite's library mode inlines assets into the css; an app build emits them as .woff2 files. Either way all of them are there.
  const interDir = fileURLToPath(new URL('../../packages/core/src/fonts/inter/', import.meta.url));
  const expected = readdirSync(interDir).filter((name) => name.endsWith('.woff2')).length;
  const emitted = files.filter((file) => file.fileName.endsWith('.woff2')).length;
  const inlined = css.match(/url\(data:font\/woff2;base64,/g)?.length ?? 0;
  expect(emitted + inlined).toBe(expected);
  expect(expected).toBeGreaterThan(0);
  expect(css).toContain('--glass-font');
  expect(css).toContain('"Inter Variable"');
  expect(css).toContain('@font-face');
});
