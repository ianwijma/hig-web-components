// An app that imports one React wrapper must not ship the other wrappers or their elements (D: Q24, G25).
// Needs `bun scripts/wrappers/build.ts --only react` first (postinstall and the package build do that).
//  - With the `/* @__PURE__ */` annotations of the generated `createWrapper` calls, one used wrapper ships alone.
//  - Without them (the bundler told to ignore annotations) only `"sideEffects": false` in packages/react
//    package.json lets the bundler drop a wrapper that is imported and not used.
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Bundles `entry` as an app would and returns the code without comments. The wrapper files are inside packages/react,
 *  so its package.json (`sideEffects`) applies to them. */
async function bundle(entry: string, annotations: boolean): Promise<string> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    resolve: { alias: { '@hig-design/core': here('../../packages/core/src/index.ts') } },
    build: {
      write: false,
      minify: false,
      lib: { entry: here(entry), formats: ['es'], fileName: 'out' },
      rolldownOptions: {
        external: [/^react(\/|$)/, /^react-dom(\/|$)/, /^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//],
        treeshake: { annotations },
      },
    },
  });
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return (
    result.output
      .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
      .map((chunk) => chunk.code)
      .join('\n')
      // The build is not minified, so the doc comments stay: tags in comments are not code.
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
  );
}

test('a bundle of GlassSpinner has the spinner and not the switch, the button or their wrappers', async () => {
  const code = await bundle('./react-tree-shake-fixture.ts', true);
  expect(code).toContain('glass-spinner');
  expect(code).toContain('createElement');
  // The button depends on the spinner (static dependencies), never the other way round.
  for (const other of ['glass-switch', 'glass-button', 'glass-surface', 'glass-backdrop', 'glass-tabler-icon', 'GlassSwitch', 'GlassButton', 'GlassSurface', 'GlassTablerIcon']) {
    expect(code).not.toContain(other);
  }
});

test('a wrapper that is imported and not used is dropped by "sideEffects": false alone, even when PURE annotations are ignored', async () => {
  const code = await bundle('./react-tree-shake-unused-fixture.ts', false);
  expect(code).not.toContain('glass-');
  expect(code).not.toContain('createWrapper');
});
