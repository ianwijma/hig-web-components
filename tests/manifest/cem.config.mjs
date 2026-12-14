// Analyzer config for tests/manifest/manifest.test.ts. Run from the repo root.
// Same options and plugins as packages/core (scripts/cem/config.mjs); only the files differ.
// CEM_GLOBS (comma separated) and CEM_OUT come from the test, which writes to a temp folder.
import { createCemConfig } from '../../scripts/cem/config.mjs';

export default createCemConfig({
  globs: (process.env.CEM_GLOBS ?? '').split(','),
  outdir: process.env.CEM_OUT,
});
