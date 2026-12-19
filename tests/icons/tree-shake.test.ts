// An app that imports one icon must not ship the other icons (D: Q24, G5-1).
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import * as tabler from '../../packages/core/src/icons/tabler.generated';

async function bundleOf(fixture: string): Promise<string> {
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
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return bundle.output
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
}

test('a bundle with tablerHome has its path data and not that of other icons', async () => {
  const code = await bundleOf('./tree-shake-fixture.ts');
  const withoutIcon = await bundleOf('./tree-shake-fixture-no-icon.ts');

  expect(code).toContain(tabler.tablerHome.nodes[0]![1].d!);
  expect(code).not.toContain(tabler.tablerStar.nodes[0]![1].d!);
  expect(code).not.toContain(tabler.tablerSettings.nodes[0]![1].d!);
  expect(code).not.toContain(tabler.tablerHomeFilled.nodes[0]![1].d!);
  expect(withoutIcon).not.toContain(tabler.tablerHome.nodes[0]![1].d!);

  // What the icon adds to the same whole-library bundle: its path data plus a little overhead (the
  // export and the node object), independent of how big the library grows.
  const added = code.length - withoutIcon.length;
  const own = JSON.stringify(tabler.tablerHome).length;
  console.log(`tablerHome adds ${added} bytes (as JSON ${own})`);
  // Measured: 1499 for tablerHome (201 as JSON): about 1300 of one-time unminified wrapper (the icon module's
  // helpers). A second icon adds about 240 more (measured 1739), so this limit rejects it.
  expect(added).toBeLessThan(own + 1400);
});
