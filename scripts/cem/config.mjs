// The one analyzer config (G22). packages/core and tests/manifest both build it, so the tests
// run on the production options. Only the globs and the output folder differ.
import { glassEventsPlugin } from './glass-events-plugin.mjs';

/** @param {{ globs: string[]; exclude?: string[]; outdir?: string }} where */
export function createCemConfig({ globs, exclude, outdir }) {
  return {
    globs,
    exclude,
    outdir,
    packagejson: false,
    // Reads `@property() accessor` as attributes and properties. Without it only `@attr` lines count.
    litelement: true,
    plugins: [glassEventsPlugin()],
  };
}
