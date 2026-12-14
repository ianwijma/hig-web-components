// Analyzer config for tests/manifest/manifest.test.ts. Run from the repo root.
// Same plugins as packages/core, but on the test element and its base class only.
// The output folder comes from CEM_OUT so a test can write to a temp folder.
import { glassEventsPlugin } from '../../scripts/cem/glass-events-plugin.mjs';

export default {
  globs: ['tests/manifest/fixtures/*.ts', 'packages/core/src/glass-element.ts'],
  outdir: process.env.CEM_OUT,
  packagejson: false,
  litelement: true,
  plugins: [glassEventsPlugin()],
};
