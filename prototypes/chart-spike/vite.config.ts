import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    // Our core sources import 'lit'; there is no root install in this folder's parent, so point them at ours.
    alias: [{ find: /^lit(\/.*)?$/, replacement: here('./node_modules/lit') + '$1' }],
  },
  server: { fs: { allow: [here('../..')] } },
});
