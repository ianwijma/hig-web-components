import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

import { babelDecorators } from '../../build/babel-decorators';

/**
 * The Tabler copyright and MIT notice: the first block comment of the generated icon module
 * (scripts/build-icons.ts). A comment in the module does not survive the build, because it
 * sits on code that is removed, so it is written as a banner on the icon chunk.
 */
function tablerNotice(): string {
  const source = readFileSync(new URL('./src/icons/tabler.generated.ts', import.meta.url), 'utf8');
  const notice = /^\/\*![\s\S]*?\*\//.exec(source)?.[0];
  if (!notice) throw new Error('src/icons/tabler.generated.ts has no license banner. Run: bun run icons');
  return notice;
}

/** The package version: part of the auto-pick cache, so a new library version benchmarks again (D: G11). */
function packageVersion(): string {
  const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version?: string };
  return manifest.version ?? '0.0.0';
}

export default defineConfig({
  plugins: [babelDecorators()],
  define: { __GLASS_VERSION__: JSON.stringify(packageVersion()) },
  build: {
    target: 'es2022',
    lib: {
      // The icon data is its own module, so `index` never includes it (G5-1).
      // The native window helper is its own entry, so an Electron main process can import it without Lit.
      entry: {
        index: 'src/index.ts',
        'icons/tabler': 'src/icons/tabler.ts',
        'native-window': 'src/native-window/native-window.ts',
      },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    // Lit is a dependency of the package; apps share one copy.
    rolldownOptions: {
      external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//],
      output: {
        // Only the chunk that holds Tabler icon data ships the Tabler notice.
        banner: (chunk) => (chunk.name === 'icons/tabler' ? tablerNotice() : ''),
      },
    },
  },
});
