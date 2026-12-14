// An app that imports one icon must not ship the other icons (D: Q24, G5-1).
import { expect, test } from 'bun:test';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import * as tabler from '../../packages/core/src/icons/tabler.generated';

test('a bundle with tablerHome has its path data and not that of other icons', async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./tree-shake-fixture.ts', import.meta.url)), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  const code = bundle.output
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');

  expect(code).toContain(tabler.tablerHome.nodes[0]![1].d!);
  expect(code).not.toContain(tabler.tablerStar.nodes[0]![1].d!);
  expect(code).not.toContain(tabler.tablerSettings.nodes[0]![1].d!);
  expect(code).not.toContain(tabler.tablerHomeFilled.nodes[0]![1].d!);

  const full = statSync(fileURLToPath(new URL('../../packages/core/src/icons/tabler.generated.ts', import.meta.url))).size;
  expect(code.length).toBeLessThan(full / 20);
});
