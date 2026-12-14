import { defineConfig } from 'vite';

import { babelDecorators } from '../../build/babel-decorators';

export default defineConfig({
  plugins: [babelDecorators()],
  build: {
    target: 'es2022',
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: 'index',
    },
    // Lit is a dependency of the package; apps share one copy.
    rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
  },
});
