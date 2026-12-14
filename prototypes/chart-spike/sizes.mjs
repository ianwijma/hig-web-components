// Builds each approach as its own entry (minified) and prints min and min+gzip bytes.
// Two runs: Lit bundled in, and Lit left out (it is shared by every approach and by the whole library).
// Run: npm run sizes
import { build } from 'vite';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const entries = ['base', 'd3', 'tanstack', 'tanstack-lit', 'chartjs', 'echarts'];
const rows = [];

for (const external of [false, true]) {
  for (const name of entries) {
    const result = await build({
      root: here,
      logLevel: 'silent',
      configFile: join(here, 'vite.config.ts'),
      build: {
        write: false,
        minify: true,
        target: 'es2022',
        lib: { entry: join(here, 'sizes', `${name}.ts`), formats: ['es'], fileName: 'out' },
        rollupOptions: { external: external ? [/^lit(\/.*)?$/, /^@lit\//] : [] },
      },
    });
    const out = (Array.isArray(result) ? result[0] : result).output.filter((o) => o.type === 'chunk');
    const code = out.map((o) => o.code).join('');
    rows.push({ entry: name, lit: external ? 'excluded' : 'included', min: Buffer.byteLength(code), gzip: gzipSync(code, { level: 9 }).length });
  }
}
console.table(rows);
