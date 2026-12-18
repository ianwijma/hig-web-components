// An app that does not register the WebGL renderer must not ship its shader or its context code, and importing
// the renderer runs nothing (D: Q24, G1-b: no module-level side effects).
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

async function bundle(fixture: string, minify = false): Promise<string> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify,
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

const MARKERS = ['#version 300 es', 'webgl2', 'WEBGL_lose_context', 'webglcontextlost', 'createShader'];
// `IntersectionObserver` is no marker of the renderer any more: the shared in-view module (`glass/in-view.ts`) holds it, and the auto-pick helper reads it too.

test('importing the WebGL renderer ships the shader and the context code', async () => {
  const code = await bundle('./tree-shake-webgl.ts');
  for (const marker of MARKERS) expect(code).toContain(marker);
});

test('an app that uses the surface and the backdrop API but not the WebGL renderer ships none of its code', async () => {
  const code = await bundle('./tree-shake-glass.ts');
  expect(code).toContain('setGlassBackdrop');
  for (const marker of MARKERS) expect(code).not.toContain(marker);
});

// The shape code (S01): only a page that installs the shape support, as a glass-effect-group does, ships it. String literals survive minifying.
// (Not `path(evenodd`: the css renderer's tail shadow (S09) writes it too, and that is always in the bundle.)
const SHAPE_MARKERS = ['glass-outline-', 'rim-clear-start', 'shadow-path'];

test('an app that uses the surface but no group ships none of the shape code', async () => {
  const code = await bundle('./tree-shake-glass.ts', true);
  expect(code).toContain('setGlassBackdrop');
  for (const marker of SHAPE_MARKERS) expect(code).not.toContain(marker);
  console.log(`[tree-shake] surface, no group, minified: ${code.length} bytes`);
});

test('an app that installs the shape support ships the shape code', async () => {
  const withShape = await bundle('./tree-shake-shape.ts', true);
  for (const marker of SHAPE_MARKERS) expect(withShape).toContain(marker);
  const without = await bundle('./tree-shake-glass.ts', true);
  console.log(`[tree-shake] with shape support, minified: ${withShape.length} bytes (surface only: ${without.length})`);
});

// The auto-pick helper (D: G11-a) is reached only from `configure` and `resetConfig`.
const HELPER_MARKERS = ['glass-auto-pick', 'watchdog stepped down'];

test('an app that never calls configure ships none of the auto-pick helper', async () => {
  const code = await bundle('./tree-shake-glass.ts');
  for (const marker of HELPER_MARKERS) expect(code).not.toContain(marker);
});

test('an app that imports only the WebGL renderer ships none of the auto-pick helper', async () => {
  const code = await bundle('./tree-shake-webgl.ts');
  for (const marker of HELPER_MARKERS) expect(code).not.toContain(marker);
});

test('an app that calls configure gets the auto-pick helper as a chunk of its own', async () => {
  const code = await bundle('./tree-shake-configure.ts');
  for (const marker of HELPER_MARKERS) expect(code).toContain(marker);
  // The chunk is only loaded with `import()`; the WebGL code stays out of it.
  expect(code).toContain('import(');
  for (const marker of MARKERS) expect(code).not.toContain(marker);
});
