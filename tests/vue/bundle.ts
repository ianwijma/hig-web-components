// Vite builds for the Vue tests. `@hig-design/core` is the source, not packages/core/dist, so the tests run before
// the package build (CI runs test:unit first and the browser shards never build).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { build, type InlineConfig, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { generateVueWrappers } from './generate';

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

const alias = [{ find: /^@hig-design\/core$/, replacement: here('../../packages/core/src/index.ts') }];

function chunks(output: unknown): Rollup.OutputChunk[] {
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return result.output.filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk');
}

const base = (): InlineConfig => ({
  configFile: false,
  logLevel: 'silent',
  plugins: [vue(), babelDecorators()],
  resolve: { alias },
  // Development Vue, so hydration mismatches are reported as warnings.
  define: { 'process.env.NODE_ENV': '"development"', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true' },
});

/** A browser bundle (IIFE named `fixture`) of an entry file, with Vue and the wrappers inside. */
export async function browserBundle(entry: string): Promise<string> {
  await generateVueWrappers();
  const output = await build({
    ...base(),
    build: { write: false, minify: false, lib: { entry: here(entry), formats: ['iife'], name: 'fixture' } },
  });
  return chunks(output)[0]!.code;
}

/** A server bundle (ES modules for Node or Bun) of an entry file, written to a temporary folder. Returns the path of
 *  the entry module. Nothing is left external, and tree shaking is off, so the whole wrapper entry and core run at
 *  load, as an app on the server would run them. */
export async function serverBundle(entry: string): Promise<string> {
  await generateVueWrappers();
  const output = await build({
    ...base(),
    ssr: { noExternal: true, target: 'node' },
    build: { write: false, minify: false, ssr: here(entry), rolldownOptions: { treeshake: false } },
  });
  const folder = mkdtempSync(join(tmpdir(), 'vue-ssr-'));
  let main = '';
  for (const chunk of chunks(output)) {
    const file = join(folder, chunk.fileName);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, chunk.code);
    if (chunk.isEntry) main = file;
  }
  return main;
}

/** A tree-shake bundle: core (from source) is inside, Vue and Lit stay external, so the output shows what an app ships. */
export async function libraryBundle(entry: string): Promise<string> {
  await generateVueWrappers();
  const output = await build({
    ...base(),
    build: {
      write: false,
      // Minified, so the doc comments in core (which name every element) are gone and only code is left.
      minify: true,
      lib: { entry: here(entry), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^vue(\/|$)/, /^@vue\//, /^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  return chunks(output).map((chunk) => chunk.code).join('\n');
}
