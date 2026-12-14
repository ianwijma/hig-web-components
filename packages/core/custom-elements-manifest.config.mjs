import { createCemConfig } from '../../scripts/cem/config.mjs';

export default createCemConfig({
  globs: ['src/**/*.ts'],
  exclude: ['src/**/*.stories.ts', 'src/icons/tabler.generated.ts'],
  outdir: '.',
});
