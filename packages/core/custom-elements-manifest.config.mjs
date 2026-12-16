import { createCemConfig } from '../../scripts/cem/config.mjs';

export default createCemConfig({
  globs: ['src/**/*.ts'],
  // The auto-pick helper and its loader are internal (D: G11-e): their test-only exports are not part of the manifest.
  exclude: ['src/**/*.stories.ts', 'src/icons/tabler.generated.ts', 'src/glass/auto-pick*.ts'],
  outdir: '.',
});
