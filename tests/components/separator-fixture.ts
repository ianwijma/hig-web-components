// Bundled and loaded in a real browser by separator.test.ts.
// The class is imported from its own file: this module must define nothing by itself (test P-10).
import { configure, define, registerRenderer, resetConfig, webglRenderer } from '../../packages/core/src/index';
import { GlassSeparator } from '../../packages/core/src/components/separator/separator';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSeparator),
  /** The class, for a property set before `define()`. */
  GlassSeparator,
  /** Registers the WebGL renderer, so `renderer="webgl"` has a tier to pick. */
  useWebgl: () => registerRenderer(webglRenderer),
};

declare global {
  interface Window {
    glassSeparator: typeof api;
  }
}

window.glassSeparator = api;
