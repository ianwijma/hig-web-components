// An app that imports one interaction helper must not ship the others, and importing runs nothing
// (D: Q24, G1-b: no module-level side effects).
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

test('importing PressController ships the press code and not hover or the focus ring', async () => {
  const code = await bundle('./tree-shake-press.ts');
  expect(code).toContain('pointerdown');
  expect(code).not.toContain('pointerenter');
  expect(code).not.toContain('hover: hover');
  expect(code).not.toContain('forced-colors');
  expect(code).not.toContain('focus-ring-apple');
  expect(code).not.toContain('aria-selected');
  expect(code).not.toContain('commandForElement');
});

test('importing ListboxController ships the listbox code and no press, hover or focus ring code', async () => {
  const code = await bundle('./tree-shake-listbox.ts');
  expect(code).toContain('aria-selected');
  expect(code).not.toContain('pointerenter');
  expect(code).not.toContain('hover: hover');
  expect(code).not.toContain('focus-ring-apple');
  expect(code).not.toContain('commandForElement');
});

test('importing remoteAction ships the key map and none of the TV focus controllers', async () => {
  const code = await bundle('./tree-shake-remote.ts');
  expect(code).toContain('MediaPlayPause');
  expect(code).not.toContain('focusin');
  expect(code).not.toContain('pointermove');
  expect(code).not.toContain('data-glass-lifted');
  expect(code).not.toContain('scrollIntoView');
  expect(code).not.toContain('aria-selected');
});

test('importing nothing glass ships no SVG lens renderer code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of ['feDisplacementMap', 'glass-lens-', 'xChannelSelector']) expect(code).not.toContain(marker);
});

test('importing other parts of the package ships no interaction code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of ['pointerdown', 'pointerenter', 'hover: hover', 'forced-colors', 'focus-ring-apple', 'aria-selected', 'commandForElement']) {
    expect(code).not.toContain(marker);
  }
});
