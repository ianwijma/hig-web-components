// An app that imports one React wrapper must not ship the other wrappers or their elements (D: Q24, G25).
// Needs `bun scripts/wrappers/build.ts --only react` first (postinstall and the package build do that).
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

test('a bundle of GlassSpinner has the spinner and not the switch, the button or their wrappers', async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    resolve: { alias: { '@hig-design/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)) } },
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./react-tree-shake-fixture.ts', import.meta.url)), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^react(\/|$)/, /^react-dom(\/|$)/, /^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  const code = bundle.output
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n')
    // The build is not minified, so the doc comments stay: tags in comments are not code.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  expect(code).toContain('glass-spinner');
  expect(code).toContain('createElement');
  for (const other of ['glass-switch', 'glass-button', 'glass-surface', 'glass-backdrop', 'glass-tabler-icon', 'GlassSwitch', 'GlassButton', 'GlassSurface', 'GlassTablerIcon']) {
    expect(code).not.toContain(other);
  }
});
