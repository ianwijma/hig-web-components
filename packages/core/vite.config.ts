import { defineConfig } from 'vite';

import { babelDecorators } from '../../build/babel-decorators';

export default defineConfig({
  plugins: [babelDecorators()],
  build: {
    target: 'es2022',
    lib: {
      // The icon data is its own module, so `index` never includes it (G5-1).
      entry: { index: 'src/index.ts', 'icons/tabler': 'src/icons/tabler.ts' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    // Lit is a dependency of the package; apps share one copy.
    rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
  },
});
