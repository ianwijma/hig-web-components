import { glassEventsPlugin } from '../../scripts/cem/glass-events-plugin.mjs';

export default {
  globs: ['src/**/*.ts'],
  exclude: ['src/**/*.stories.ts', 'src/icons/tabler.generated.ts'],
  outdir: '.',
  plugins: [glassEventsPlugin()],
};
